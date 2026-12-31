/// <reference lib="webworker" />

interface TinyAsrExports {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(mPtr: number, mLen: number, vPtr: number, vLen: number, errPtr: number, errLen: number): number;
  tinyasr_set_para(mPtr: number, pPtr: number, pLen: number, errPtr: number, errLen: number): number;
  tinyasr_file_new(mPtr: number, langPtr: number, beam: number, errPtr: number, errLen: number): number;
  tinyasr_file_push(fPtr: number, pcmPtr: number, samples: number): void;
  tinyasr_file_next(fPtr: number): number;
  tinyasr_file_finish(fPtr: number): void;
  tinyasr_file_free(fPtr: number): void;
  tinyasr_file_position(fPtr: number): number;
}

const CACHE_NAME = "loqi-tinyasr-v1";
const MODEL_SOURCES = [
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models",
  "https://dkaraush.github.io/tinyasr/models",
  "https://raw.githubusercontent.com/dkaraush/tinyasr/main/models",
];

let wasm: TinyAsrExports | null = null;
let vadBytes: Uint8Array | null = null;
let paraBytes: Uint8Array | null = null;
const loadedModels = new Map<string, number>();

const mem = () => new Uint8Array(wasm!.memory.buffer);

function readCStr(ptr: number): string {
  if (!ptr) return "";
  const m = mem();
  let end = ptr;
  while (m[end]) end += 1;
  return new TextDecoder().decode(m.slice(ptr, end));
}

function allocBytes(bytes: Uint8Array): [number, number] {
  const ptr = wasm!.tinyasr_alloc(bytes.length);
  mem().set(bytes, ptr);
  return [ptr, bytes.length];
}

function allocCStr(s: string): [number, number] {
  return allocBytes(new TextEncoder().encode(`${s}\0`));
}

function freePair([ptr, len]: [number, number]): void {
  wasm!.tinyasr_dealloc(ptr, len);
}

async function gunzipIfNeeded(buf: ArrayBuffer): Promise<Uint8Array> {
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return new Uint8Array(buf);
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support DecompressionStream for .gz model loading.");
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  const out = await new Response(stream).arrayBuffer();
  return new Uint8Array(out);
}

async function fetchCachedBytes(
  filename: string,
  onProgress?: (fraction: number) => void,
): Promise<Uint8Array> {
  const cache = typeof caches !== "undefined" ? await caches.open(CACHE_NAME) : null;
  const cacheKey = `https://loqi-tinyasr.cache/${filename}`;
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      onProgress?.(1);
      return gunzipIfNeeded(await hit.arrayBuffer());
    }
  }

  let lastErr: Error | null = null;
  for (const base of MODEL_SOURCES) {
    const url = `${base}/${filename}`;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        lastErr = new Error(`Model fetch HTTP ${res.status} (${filename})`);
        continue;
      }
      const total = Number(res.headers.get("Content-Length") || 0);
      if (res.body && total > 0) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            onProgress?.(Math.min(0.99, received / total));
          }
        }
        const merged = new Uint8Array(received);
        let pos = 0;
        for (const c of chunks) {
          merged.set(c, pos);
          pos += c.byteLength;
        }
        if (cache) {
          await cache.put(cacheKey, new Response(merged, { headers: { "Content-Type": "application/gzip" } }));
        }
        onProgress?.(1);
        return gunzipIfNeeded(merged.buffer);
      }
      const arr = await res.arrayBuffer();
      if (cache) {
        await cache.put(cacheKey, new Response(arr, { headers: { "Content-Type": "application/gzip" } }));
      }
      onProgress?.(1);
      return gunzipIfNeeded(arr);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr || new Error(`Failed to fetch model file: ${filename}`);
}

async function ensureWasm(): Promise<void> {
  if (wasm) return;
  const origin = self.location.origin;
  const imports = { env: { now: () => performance.now() / 1000 } };
  for (const candidate of ["tinyasr-relaxed.wasm", "tinyasr.wasm"]) {
    try {
      const res = await fetch(`${origin}/tinyasr/${candidate}`);
      if (!res.ok) continue;
      const bytes = await res.arrayBuffer();
      const inst = await WebAssembly.instantiate(bytes, imports);
      wasm = inst.instance.exports as unknown as TinyAsrExports;
      return;
    } catch {
      // Fallback from relaxed SIMD to baseline SIMD/WASM
    }
  }
  throw new Error("Could not initialize TinyASR WebAssembly binary.");
}

async function ensureModel(modelFile: string): Promise<number> {
  const existing = loadedModels.get(modelFile);
  if (existing) return existing;

  await ensureWasm();
  if (!vadBytes) {
    postMessage({ type: "stage", stage: "prepare", progress: 0.1 });
    vadBytes = await fetchCachedBytes("silero_vad.onnx.gz");
  }
  if (!paraBytes) {
    paraBytes = await fetchCachedBytes("tinypar.tpar.gz");
  }

  const modBytes = await fetchCachedBytes(modelFile, (frac) => {
    postMessage({ type: "stage", stage: "prepare", progress: 0.15 + frac * 0.85 });
  });

  const a = allocBytes(modBytes);
  const v = allocBytes(vadBytes);
  const errPtr = wasm!.tinyasr_alloc(256);
  mem()[errPtr] = 0;
  const ptr = wasm!.tinyasr_load(a[0], a[1], v[0], v[1], errPtr, 256);
  freePair(a);
  freePair(v);
  const errMsg = readCStr(errPtr);
  wasm!.tinyasr_dealloc(errPtr, 256);

  if (!ptr) {
    throw new Error(errMsg || `tinyasr_load failed for ${modelFile}`);
  }

  const pb = allocBytes(paraBytes);
  const pe = wasm!.tinyasr_alloc(256);
  wasm!.tinyasr_set_para(ptr, pb[0], pb[1], pe, 256);
  freePair(pb);
  wasm!.tinyasr_dealloc(pe, 256);

  loadedModels.set(modelFile, ptr);
  return ptr;
}

self.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data;
  if (msg?.type !== "transcribe") return;

  try {
    const modelPtr = await ensureModel(msg.modelFile);
    const pcm: Float32Array = msg.pcm;
    const totalSec = pcm.length / 16000;

    postMessage({ type: "stage", stage: "transcribe", progress: 0 });
    const l = allocCStr(msg.lang);
    const errPtr = wasm!.tinyasr_alloc(512);
    mem()[errPtr] = 0;
    const fileHandle = wasm!.tinyasr_file_new(modelPtr, l[0], 1, errPtr, 512);
    const errMsg = readCStr(errPtr);
    freePair(l);
    wasm!.tinyasr_dealloc(errPtr, 512);
    if (!fileHandle) {
      throw new Error(errMsg || `Could not open TinyASR session for lang=${msg.lang}`);
    }

    const words: { text: string; start: number; end: number }[] = [];
    const drain = () => {
      for (let r = wasm!.tinyasr_file_next(fileHandle); r; r = wasm!.tinyasr_file_next(fileHandle)) {
        const parsed = JSON.parse(readCStr(r));
        if (Array.isArray(parsed)) {
          for (const w of parsed) {
            words.push({
              text: String(w.text ?? w.w ?? w.word ?? ""),
              start: Number(w.start ?? 0),
              end: Number(w.end ?? w.start ?? 0),
            });
          }
        }
      }
    };

    const chunkSize = 80000;
    for (let off = 0; off < pcm.length; off += chunkSize) {
      const ch = pcm.subarray(off, Math.min(off + chunkSize, pcm.length));
      const pPtr = wasm!.tinyasr_alloc(ch.length * 4);
      new Float32Array(wasm!.memory.buffer, pPtr, ch.length).set(ch);
      try {
        wasm!.tinyasr_file_push(fileHandle, pPtr, ch.length);
      } finally {
        wasm!.tinyasr_dealloc(pPtr, ch.length * 4);
      }
      drain();
      const frac = totalSec > 0 ? Math.min(0.99, wasm!.tinyasr_file_position(fileHandle) / totalSec) : 0.99;
      postMessage({ type: "stage", stage: "transcribe", progress: Math.max(frac, off / pcm.length) });
    }

    wasm!.tinyasr_file_finish(fileHandle);
    drain();
    wasm!.tinyasr_file_free(fileHandle);

    postMessage({ type: "done", words, durationSec: totalSec });
  } catch (err) {
    postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};

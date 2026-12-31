import {
  idbDeleteRecording,
  idbGetStored,
  idbPutStored,
  romanizeHinglish,
} from "./browserStore";
import type {
  JobStage,
  LanguageMode,
  RecordingItem,
  Segment,
  Speaker,
  TranscriptResponse,
} from "./types";

interface ActiveJob {
  worker: Worker | null;
  cancelled: boolean;
}

const activeJobs = new Map<string, ActiveJob>();

function modelForLanguage(mode: LanguageMode): {
  modelFile: string;
  lang: string;
  label: string;
} {
  if (mode === "en") {
    return { modelFile: "en-ru-uk.tzf.gz", lang: "en", label: "tinyasr-en (31.9 MB)" };
  }
  if (mode === "hi") {
    return { modelFile: "hi-mr-ur.tzf.gz", lang: "hi-Deva", label: "tinyasr-hi (30.4 MB)" };
  }
  // Default "hinglish" and "auto": hi-mr-ur pack in Hindi + inline-English mode
  return { modelFile: "hi-mr-ur.tzf.gz", lang: "hi", label: "tinyasr-hi-en (30.4 MB)" };
}

async function decodeTo16kMono(file: File): Promise<{ pcm: Float32Array; durationMs: number }> {
  const arr = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arr);
    const durationMs = Math.round(decoded.duration * 1000);
    if (decoded.sampleRate === 16000 && decoded.numberOfChannels === 1) {
      return { pcm: new Float32Array(decoded.getChannelData(0)), durationMs };
    }
    const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
    const offline = new OfflineAudioContext(1, targetLen, 16000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const resampled = await offline.startRendering();
    return { pcm: new Float32Array(resampled.getChannelData(0)), durationMs };
  } finally {
    await ctx.close().catch(() => {});
  }
}

function groupWordsIntoSegments(
  recordingId: string,
  speakerId: string,
  words: { text: string; start: number; end: number }[],
): Segment[] {
  const clean = words.filter((w) => w.text.trim().length > 0);
  if (clean.length === 0) return [];

  const segments: Segment[] = [];
  let bucket: typeof clean = [];

  const flush = () => {
    if (bucket.length === 0) return;
    const raw = bucket.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim();
    const startMs = Math.max(0, Math.round(bucket[0].start * 1000));
    const endMs = Math.max(startMs + 200, Math.round(bucket[bucket.length - 1].end * 1000));
    segments.push({
      id: `seg_${recordingId}_${segments.length + 1}`,
      speaker_id: speakerId,
      start_ms: startMs,
      end_ms: endMs,
      text: raw,
      text_roman: romanizeHinglish(raw),
      revision: 1,
    });
    bucket = [];
  };

  for (let i = 0; i < clean.length; i += 1) {
    const w = clean[i];
    const prev = bucket[bucket.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    const span = bucket.length > 0 ? w.end - bucket[0].start : 0;
    if (bucket.length > 0 && (gap >= 1.1 || span >= 12 || bucket.length >= 28)) {
      flush();
    }
    bucket.push(w);
    if (/[.।?!]$/.test(w.text.trim()) && bucket.length >= 6) {
      flush();
    }
  }
  flush();
  return segments;
}

export async function startBrowserTranscription(params: {
  file: File;
  title: string;
  languageMode: LanguageMode;
  minSpeakers?: number;
  maxSpeakers?: number;
  speakerNames?: string;
}): Promise<RecordingItem> {
  const id = `loc_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const nowIso = new Date().toISOString();
  const extMatch = /\.([^.]+)$/.exec(params.file.name);
  const ext = extMatch ? extMatch[1].toLowerCase() : "audio";
  const cfg = modelForLanguage(params.languageMode);

  const parsedSpeakers = (params.speakerNames || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const speakers: Speaker[] =
    parsedSpeakers.length > 0
      ? parsedSpeakers.map((name, i) => ({ id: `spk_${id}_${i + 1}`, name }))
      : [{ id: `spk_${id}_1`, name: "Speaker 1" }];

  const rec: RecordingItem = {
    id,
    title: params.title.trim() || params.file.name.replace(/\.[^.]+$/, ""),
    original_name: params.file.name,
    ext,
    size_bytes: params.file.size,
    duration_ms: null,
    language_mode: params.languageMode,
    min_speakers: params.minSpeakers ?? null,
    max_speakers: params.maxSpeakers ?? null,
    created_at: nowIso,
    speaker_count: speakers.length,
    job: {
      id: `job_${id}`,
      recording_id: id,
      status: "running",
      stage: "prepare",
      progress: 0.05,
      cancel_requested: 0,
      attempts: 1,
      error: null,
      warning:
        "Browser TinyASR WASM runs on-device CPU without automatic speaker diarization. Rename or reassign speaker turns below after completion.",
      asr_model: cfg.label,
      created_at: nowIso,
      started_at: nowIso,
      finished_at: null,
      queue_position: null,
    },
  };

  const emptyTranscript: TranscriptResponse = {
    recording_id: id,
    speakers,
    segments: [],
  };

  await idbPutStored({ rec, transcript: emptyTranscript }, params.file);

  const ctrl: ActiveJob = { worker: null, cancelled: false };
  activeJobs.set(id, ctrl);

  void (async () => {
    try {
      const { pcm, durationMs } = await decodeTo16kMono(params.file);
      if (ctrl.cancelled) return;

      const updatedRec: RecordingItem = { ...rec, duration_ms: durationMs };
      await idbPutStored({ rec: updatedRec, transcript: emptyTranscript });

      const worker = new Worker(new URL("./tinyasrWorker.ts", import.meta.url), {
        type: "module",
      });
      ctrl.worker = worker;

      const updateJob = async (
        status: "running" | "done" | "failed" | "cancelled",
        stage: JobStage | null,
        progress: number | null,
        error: string | null = null,
        segments?: Segment[],
      ) => {
        const cur = await idbGetStored(id);
        if (!cur) return;
        const nextRec: RecordingItem = {
          ...cur.rec,
          job: {
            ...cur.rec.job!,
            status,
            stage,
            progress,
            error,
            finished_at: status === "done" || status === "failed" || status === "cancelled" ? new Date().toISOString() : null,
          },
        };
        const nextTx = segments
          ? { ...cur.transcript, segments }
          : cur.transcript;
        await idbPutStored({ rec: nextRec, transcript: nextTx });
      };

      worker.onmessage = async (ev: MessageEvent) => {
        if (ctrl.cancelled) return;
        const msg = ev.data;
        if (msg.type === "stage") {
          await updateJob("running", msg.stage, msg.progress);
        } else if (msg.type === "done") {
          const segs = groupWordsIntoSegments(id, speakers[0].id, msg.words || []);
          await updateJob("done", "merge", 1, null, segs);
          worker.terminate();
          activeJobs.delete(id);
        } else if (msg.type === "error") {
          await updateJob("failed", "transcribe", null, msg.message || "TinyASR WASM error.");
          worker.terminate();
          activeJobs.delete(id);
        }
      };

      worker.onerror = async (ev) => {
        if (ctrl.cancelled) return;
        await updateJob("failed", "transcribe", null, ev.message || "Worker execution failed.");
        worker.terminate();
        activeJobs.delete(id);
      };

      worker.postMessage(
        { type: "transcribe", modelFile: cfg.modelFile, lang: cfg.lang, pcm },
        [pcm.buffer],
      );
    } catch (err) {
      if (!ctrl.cancelled) {
        const cur = await idbGetStored(id);
        if (cur) {
          await idbPutStored({
            ...cur,
            rec: {
              ...cur.rec,
              job: {
                ...cur.rec.job!,
                status: "failed",
                error: err instanceof Error ? err.message : String(err),
                finished_at: new Date().toISOString(),
              },
            },
          });
        }
      }
      activeJobs.delete(id);
    }
  })();

  return rec;
}

export async function cancelBrowserTranscription(id: string): Promise<void> {
  const ctrl = activeJobs.get(id);
  if (ctrl) {
    ctrl.cancelled = true;
    ctrl.worker?.terminate();
    activeJobs.delete(id);
  }
  const cur = await idbGetStored(id);
  if (cur && cur.rec.job) {
    await idbPutStored({
      ...cur,
      rec: {
        ...cur.rec,
        job: {
          ...cur.rec.job,
          status: "cancelled",
          finished_at: new Date().toISOString(),
        },
      },
    });
  }
}

export async function retryBrowserTranscription(id: string): Promise<void> {
  await idbDeleteRecording(id);
  throw new Error("Please re-upload the file to re-run browser WASM transcription.");
}

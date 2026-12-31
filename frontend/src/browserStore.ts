import type {
  ExportFormat,
  RecordingItem,
  ScriptMode,
  Segment,
  Speaker,
  TranscriptResponse,
} from "./types";

const DB_NAME = "loqi_transcribe_local";
const DB_VERSION = 1;
const STORE_RECS = "recordings";
const STORE_AUDIO = "audio";

export interface StoredRecord {
  rec: RecordingItem;
  transcript: TranscriptResponse;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECS)) {
        db.createObjectStore(STORE_RECS, { keyPath: "rec.id" });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB."));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted."));
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB request failed."));
  });
}

export async function idbListRecordings(): Promise<RecordingItem[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECS, "readonly");
  const rows = await reqPromise<StoredRecord[]>(tx.objectStore(STORE_RECS).getAll());
  db.close();
  return rows
    .map((r) => r.rec)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function idbGetStored(id: string): Promise<StoredRecord | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECS, "readonly");
  const row = await reqPromise<StoredRecord | undefined>(tx.objectStore(STORE_RECS).get(id));
  db.close();
  return row ?? null;
}

export async function idbPutStored(stored: StoredRecord, audioBlob?: Blob): Promise<void> {
  const db = await openDb();
  const stores = audioBlob ? [STORE_RECS, STORE_AUDIO] : [STORE_RECS];
  const tx = db.transaction(stores, "readwrite");
  tx.objectStore(STORE_RECS).put(stored);
  if (audioBlob) {
    tx.objectStore(STORE_AUDIO).put({ id: stored.rec.id, blob: audioBlob });
  }
  await txDone(tx);
  db.close();
}

export async function idbDeleteRecording(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_RECS, STORE_AUDIO], "readwrite");
  tx.objectStore(STORE_RECS).delete(id);
  tx.objectStore(STORE_AUDIO).delete(id);
  await txDone(tx);
  db.close();
}

export async function idbGetAudioBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_AUDIO, "readonly");
  const row = await reqPromise<{ id: string; blob: Blob } | undefined>(
    tx.objectStore(STORE_AUDIO).get(id),
  );
  db.close();
  return row?.blob ?? null;
}

async function updateStored(
  recordingId: string,
  mutator: (stored: StoredRecord) => StoredRecord,
): Promise<StoredRecord> {
  const stored = await idbGetStored(recordingId);
  if (!stored) throw new Error(`Recording not found: ${recordingId}`);
  const next = mutator(stored);
  await idbPutStored(next);
  return next;
}

export async function idbPatchSegment(
  segmentId: string,
  payload: {
    text?: string;
    speaker_id?: string;
    new_speaker?: string;
    revision: number;
  },
): Promise<Segment> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECS, "readwrite");
  const store = tx.objectStore(STORE_RECS);
  const all = await reqPromise<StoredRecord[]>(store.getAll());

  let updatedSeg: Segment | null = null;
  for (const item of all) {
    const idx = item.transcript.segments.findIndex((s) => s.id === segmentId);
    if (idx === -1) continue;

    const seg = item.transcript.segments[idx];
    if (seg.revision !== payload.revision) {
      db.close();
      throw new Error("Segment changed in another tab. Refresh and try again.");
    }

    let nextSpeakerId = payload.speaker_id ?? seg.speaker_id;
    const speakers = [...item.transcript.speakers];
    if (payload.new_speaker && payload.new_speaker.trim()) {
      const clean = payload.new_speaker.trim();
      const existing = speakers.find(
        (sp) => sp.name.toLowerCase() === clean.toLowerCase(),
      );
      if (existing) {
        nextSpeakerId = existing.id;
      } else {
        const newSpk: Speaker = { id: `spk_${crypto.randomUUID().slice(0, 8)}`, name: clean };
        speakers.push(newSpk);
        nextSpeakerId = newSpk.id;
      }
    }

    const nextText = payload.text !== undefined ? payload.text : seg.text;
    updatedSeg = {
      ...seg,
      text: nextText,
      text_roman: payload.text !== undefined ? romanizeHinglish(nextText) : seg.text_roman,
      speaker_id: nextSpeakerId,
      revision: seg.revision + 1,
    };

    const nextSegments = [...item.transcript.segments];
    nextSegments[idx] = updatedSeg;
    const nextItem: StoredRecord = {
      rec: { ...item.rec, speaker_count: speakers.length },
      transcript: {
        ...item.transcript,
        speakers,
        segments: nextSegments,
      },
    };
    store.put(nextItem);
    break;
  }

  await txDone(tx);
  db.close();
  if (!updatedSeg) throw new Error(`Segment not found: ${segmentId}`);
  return updatedSeg;
}

export async function idbPatchSpeaker(speakerId: string, name: string): Promise<Speaker> {
  const clean = name.trim();
  if (!clean) throw new Error("Speaker name cannot be empty.");
  const db = await openDb();
  const tx = db.transaction(STORE_RECS, "readwrite");
  const store = tx.objectStore(STORE_RECS);
  const all = await reqPromise<StoredRecord[]>(store.getAll());

  let found: Speaker | null = null;
  for (const item of all) {
    const idx = item.transcript.speakers.findIndex((s) => s.id === speakerId);
    if (idx === -1) continue;
    found = { ...item.transcript.speakers[idx], name: clean };
    const speakers = [...item.transcript.speakers];
    speakers[idx] = found;
    store.put({
      ...item,
      transcript: { ...item.transcript, speakers },
    });
    break;
  }

  await txDone(tx);
  db.close();
  if (!found) throw new Error(`Speaker not found: ${speakerId}`);
  return found;
}

export async function idbBatchPatchSpeakers(
  recordingId: string,
  updates: { id: string; name: string }[],
): Promise<{ recording_id: string; speakers: Speaker[] }> {
  const map = new Map(updates.map((u) => [u.id, u.name.trim()]));
  const next = await updateStored(recordingId, (item) => {
    const speakers = item.transcript.speakers.map((s) => {
      const candidate = map.get(s.id);
      return candidate ? { ...s, name: candidate } : s;
    });
    return { ...item, transcript: { ...item.transcript, speakers } };
  });
  return { recording_id: recordingId, speakers: next.transcript.speakers };
}

export async function idbMergeSpeaker(
  speakerId: string,
  intoId: string,
): Promise<TranscriptResponse> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECS, "readwrite");
  const store = tx.objectStore(STORE_RECS);
  const all = await reqPromise<StoredRecord[]>(store.getAll());

  let result: TranscriptResponse | null = null;
  for (const item of all) {
    if (!item.transcript.speakers.some((s) => s.id === speakerId)) continue;
    const speakers = item.transcript.speakers.filter((s) => s.id !== speakerId);
    const segments = item.transcript.segments.map((seg) =>
      seg.speaker_id === speakerId ? { ...seg, speaker_id: intoId } : seg,
    );
    const nextItem: StoredRecord = {
      rec: { ...item.rec, speaker_count: speakers.length },
      transcript: { ...item.transcript, speakers, segments },
    };
    store.put(nextItem);
    result = nextItem.transcript;
    break;
  }

  await txDone(tx);
  db.close();
  if (!result) throw new Error(`Speaker not found: ${speakerId}`);
  return result;
}

// Lightweight Devanagari -> readable Roman Hinglish mapper for client-side WASM mode
const DEVA_CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "क़": "q", "ख़": "kh",
  "ग़": "gh", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f",
};
const DEVA_VOWELS: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri",
};
const DEVA_MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri",
  "ं": "n", "ँ": "n", "ः": "h",
};

export function romanizeHinglish(text: string): string {
  if (!/[\u0900-\u097F]/.test(text)) return text;
  let out = "";
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === "।") {
      out += ".";
      continue;
    }
    if (ch === "्" || ch === "़") continue;
    if (DEVA_VOWELS[ch]) {
      out += DEVA_VOWELS[ch];
      continue;
    }
    if (DEVA_MATRAS[ch]) {
      out += DEVA_MATRAS[ch];
      continue;
    }
    if (DEVA_CONSONANTS[ch]) {
      out += DEVA_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next && next !== "्" && !DEVA_MATRAS[next] && next !== "़" && DEVA_CONSONANTS[next]) {
        out += "a";
      } else if (next && (next === "ं" || next === "ँ")) {
        out += "a";
      }
      continue;
    }
    out += ch;
  }
  return out.replace(/\s+/g, " ").trim();
}

function fmtSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function buildExportBlob(
  rec: RecordingItem,
  transcript: TranscriptResponse,
  format: ExportFormat,
  script: ScriptMode,
): { blob: Blob; filename: string } {
  const spkMap = new Map(transcript.speakers.map((s) => [s.id, s.name]));
  const getText = (seg: Segment) => (script === "roman" ? seg.text_roman || seg.text : seg.text);
  const baseName = (rec.title || rec.original_name || rec.id).replace(/[^a-zA-Z0-9._-]+/g, "_");

  if (format === "json") {
    const payload = {
      recording_id: rec.id,
      title: rec.title,
      language_mode: rec.language_mode,
      script,
      speakers: transcript.speakers,
      segments: transcript.segments.map((s) => ({
        ...s,
        speaker: spkMap.get(s.speaker_id) || s.speaker_id,
        display_text: getText(s),
      })),
    };
    return {
      blob: new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
      filename: `${baseName}.json`,
    };
  }

  if (format === "srt") {
    const body = transcript.segments
      .map((seg, i) => {
        const spk = spkMap.get(seg.speaker_id) || "Speaker 1";
        return `${i + 1}\n${fmtSrtTime(seg.start_ms)} --> ${fmtSrtTime(seg.end_ms)}\n[${spk}] ${getText(seg)}\n`;
      })
      .join("\n");
    return {
      blob: new Blob([body], { type: "application/x-subrip;charset=utf-8" }),
      filename: `${baseName}.srt`,
    };
  }

  if (format === "md") {
    const lines = [
      `# ${rec.title}`,
      "",
      `- **Language Mode:** ${rec.language_mode}`,
      `- **Script:** ${script}`,
      `- **Engine:** ${rec.job?.asr_model || "tinyasr-wasm"}`,
      "",
      ...transcript.segments.map((seg) => {
        const spk = spkMap.get(seg.speaker_id) || "Speaker 1";
        return `**${spk}** \`[${fmtClock(seg.start_ms)}]\` — ${getText(seg)}`;
      }),
    ];
    return {
      blob: new Blob([lines.join("\n\n")], { type: "text/markdown;charset=utf-8" }),
      filename: `${baseName}.md`,
    };
  }

  const txt = transcript.segments
    .map((seg) => {
      const spk = spkMap.get(seg.speaker_id) || "Speaker 1";
      return `[${fmtClock(seg.start_ms)}] ${spk}: ${getText(seg)}`;
    })
    .join("\n");
  return {
    blob: new Blob([txt], { type: "text/plain;charset=utf-8" }),
    filename: `${baseName}.txt`,
  };
}

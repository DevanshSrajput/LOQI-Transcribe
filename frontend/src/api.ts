import {
  cancelBrowserTranscription,
  retryBrowserTranscription,
  startBrowserTranscription,
} from "./browserAsr";
import {
  buildExportBlob,
  idbBatchPatchSpeakers,
  idbDeleteRecording,
  idbGetAudioBlob,
  idbGetStored,
  idbListRecordings,
  idbMergeSpeaker,
  idbPatchSegment,
  idbPatchSpeaker,
} from "./browserStore";
import type {
  ExportFormat,
  HealthResponse,
  LanguageMode,
  RecordingItem,
  ScriptMode,
  Segment,
  Speaker,
  TranscriptResponse,
} from "./types";

export type EnginePreference = "auto" | "browser" | "backend";
export type ActiveEngineMode = "backend" | "browser";

const PREF_KEY = "loqi-engine-mode";

export function getPreferredEngineMode(): EnginePreference {
  const saved = localStorage.getItem(PREF_KEY);
  if (saved === "browser" || saved === "backend" || saved === "auto") return saved;
  return "auto";
}

export function setPreferredEngineMode(mode: EnginePreference): void {
  localStorage.setItem(PREF_KEY, mode);
  cachedBackendAvailable = null;
}

let cachedBackendAvailable: boolean | null = null;
let lastProbeMs = 0;

async function probeBackend(): Promise<HealthResponse | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 1800);
  try {
    const res = await fetch("/api/health", { signal: ctrl.signal });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function isBackendAvailable(): Promise<boolean> {
  const pref = getPreferredEngineMode();
  if (pref === "browser") return false;
  if (pref === "backend") return true;
  if (cachedBackendAvailable !== null && Date.now() - lastProbeMs < 15000) {
    return cachedBackendAvailable;
  }
  const hp = await probeBackend();
  cachedBackendAvailable = hp !== null;
  lastProbeMs = Date.now();
  return cachedBackendAvailable;
}

export async function getActiveEngineMode(): Promise<ActiveEngineMode> {
  return (await isBackendAvailable()) ? "backend" : "browser";
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let code = "http_error";
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error?.message) {
        code = data.error.code || code;
        msg = data.error.message;
      }
    } catch {
      // Fallback to status text
    }
    throw new ApiClientError(res.status, code, msg);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

function isLocalId(id: string): boolean {
  return id.startsWith("loc_");
}

export async function fetchHealth(): Promise<HealthResponse & { mode?: ActiveEngineMode; backend_reachable?: boolean }> {
  const pref = getPreferredEngineMode();
  const hp = pref === "browser" ? null : await probeBackend();
  cachedBackendAvailable = hp !== null;
  lastProbeMs = Date.now();

  if (hp && pref !== "browser") {
    return { ...hp, mode: "backend", backend_reachable: true };
  }

  return {
    status: "ok",
    ffmpeg_present: true,
    gpu: { available: false, device_name: "TinyASR WebAssembly (On-Device CPU)" },
    models_present: { asr: true, diarize: false },
    missing_models: [],
    worker_heartbeat_age_s: 0,
    mode: "browser",
    backend_reachable: hp !== null,
  };
}

export async function listRecordings(): Promise<RecordingItem[]> {
  const browserRecs = await idbListRecordings();
  if (!(await isBackendAvailable())) {
    return browserRecs;
  }
  try {
    const res = await fetch("/api/recordings");
    const backendRecs = await parseJsonOrThrow<RecordingItem[]>(res);
    return [...browserRecs, ...backendRecs].sort((a, b) =>
      a.created_at < b.created_at ? 1 : -1,
    );
  } catch {
    cachedBackendAvailable = false;
    return browserRecs;
  }
}

export async function getRecording(id: string): Promise<RecordingItem> {
  if (isLocalId(id) || !(await isBackendAvailable())) {
    const stored = await idbGetStored(id);
    if (!stored) throw new ApiClientError(404, "not_found", "Recording not found on this device.");
    return stored.rec;
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}`);
  return parseJsonOrThrow<RecordingItem>(res);
}

export async function uploadRecording(
  params: {
    file: File;
    title: string;
    languageMode: LanguageMode;
    minSpeakers?: number;
    maxSpeakers?: number;
    speakerNames?: string;
  },
  onProgress: (fraction: number) => void,
): Promise<RecordingItem> {
  if (!(await isBackendAvailable())) {
    onProgress(0.4);
    const rec = await startBrowserTranscription(params);
    onProgress(1);
    return rec;
  }

  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", params.file);
    if (params.title.trim()) {
      form.append("title", params.title.trim());
    }
    form.append("language_mode", params.languageMode);
    if (params.minSpeakers) {
      form.append("min_speakers", String(params.minSpeakers));
    }
    if (params.maxSpeakers) {
      form.append("max_speakers", String(params.maxSpeakers));
    }
    if (params.speakerNames && params.speakerNames.trim()) {
      form.append("speaker_names", params.speakerNames.trim());
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/recordings");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(ev.loaded / ev.total);
      }
    };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as RecordingItem);
        } else {
          reject(
            new ApiClientError(
              xhr.status,
              body?.error?.code || "upload_failed",
              body?.error?.message || `Upload failed (${xhr.status})`,
            ),
          );
        }
      } catch {
        reject(new ApiClientError(xhr.status, "upload_failed", "Invalid server response."));
      }
    };
    xhr.onerror = () => {
      reject(new ApiClientError(0, "network_error", "Network error during upload."));
    };
    xhr.send(form);
  });
}

export async function deleteRecording(id: string): Promise<void> {
  if (isLocalId(id) || !(await isBackendAvailable())) {
    await cancelBrowserTranscription(id).catch(() => {});
    await idbDeleteRecording(id);
    return;
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}`, { method: "DELETE" });
  return parseJsonOrThrow<void>(res);
}

export async function cancelRecording(id: string): Promise<void> {
  if (isLocalId(id) || !(await isBackendAvailable())) {
    await cancelBrowserTranscription(id);
    return;
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}/cancel`, { method: "POST" });
  await parseJsonOrThrow(res);
}

export async function retryRecording(id: string): Promise<void> {
  if (isLocalId(id) || !(await isBackendAvailable())) {
    await retryBrowserTranscription(id);
    return;
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}/retry`, { method: "POST" });
  await parseJsonOrThrow(res);
}

export async function getTranscript(id: string): Promise<TranscriptResponse> {
  if (isLocalId(id) || !(await isBackendAvailable())) {
    const stored = await idbGetStored(id);
    if (!stored) throw new ApiClientError(404, "not_found", "Transcript not found on this device.");
    return stored.transcript;
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}/transcript`);
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export async function patchSegment(
  segmentId: string,
  payload: {
    text?: string;
    speaker_id?: string;
    new_speaker?: string;
    revision: number;
  },
): Promise<Segment> {
  if (segmentId.includes("loc_") || !(await isBackendAvailable())) {
    return idbPatchSegment(segmentId, payload);
  }
  const res = await fetch(`/api/segments/${encodeURIComponent(segmentId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<Segment>(res);
}

export async function patchSpeaker(speakerId: string, name: string): Promise<Speaker> {
  if (speakerId.includes("loc_") || !(await isBackendAvailable())) {
    return idbPatchSpeaker(speakerId, name);
  }
  const res = await fetch(`/api/speakers/${encodeURIComponent(speakerId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return parseJsonOrThrow<Speaker>(res);
}

export async function batchPatchSpeakers(
  recordingId: string,
  speakers: { id: string; name: string }[],
): Promise<{ recording_id: string; speakers: Speaker[] }> {
  if (isLocalId(recordingId) || !(await isBackendAvailable())) {
    return idbBatchPatchSpeakers(recordingId, speakers);
  }
  const res = await fetch(`/api/recordings/${encodeURIComponent(recordingId)}/speakers`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ speakers }),
  });
  return parseJsonOrThrow<{ recording_id: string; speakers: Speaker[] }>(res);
}

export async function mergeSpeaker(speakerId: string, intoId: string): Promise<TranscriptResponse> {
  if (speakerId.includes("loc_") || !(await isBackendAvailable())) {
    return idbMergeSpeaker(speakerId, intoId);
  }
  const res = await fetch(`/api/speakers/${encodeURIComponent(speakerId)}/merge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ into_id: intoId }),
  });
  return parseJsonOrThrow<TranscriptResponse>(res);
}

export function getAudioUrl(recordingId: string): string {
  return `/api/recordings/${encodeURIComponent(recordingId)}/audio`;
}

export async function resolveAudioUrl(
  recordingId: string,
): Promise<{ url: string; revoke: boolean }> {
  if (isLocalId(recordingId) || !(await isBackendAvailable())) {
    const blob = await idbGetAudioBlob(recordingId);
    if (!blob) return { url: "", revoke: false };
    return { url: URL.createObjectURL(blob), revoke: true };
  }
  return { url: getAudioUrl(recordingId), revoke: false };
}

export function getExportUrl(recordingId: string, format: ExportFormat, script: ScriptMode): string {
  return `/api/recordings/${encodeURIComponent(recordingId)}/export?format=${format}&script=${script}`;
}

export async function downloadExport(
  recordingId: string,
  format: ExportFormat,
  script: ScriptMode,
): Promise<void> {
  if (isLocalId(recordingId) || !(await isBackendAvailable())) {
    const stored = await idbGetStored(recordingId);
    if (!stored) throw new ApiClientError(404, "not_found", "Recording not found.");
    const { blob, filename } = buildExportBlob(stored.rec, stored.transcript, format, script);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const a = document.createElement("a");
  a.href = getExportUrl(recordingId, format, script);
  a.download = "";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

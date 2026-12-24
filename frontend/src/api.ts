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

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch("/api/health");
  return parseJsonOrThrow<HealthResponse>(res);
}

export async function listRecordings(): Promise<RecordingItem[]> {
  const res = await fetch("/api/recordings");
  return parseJsonOrThrow<RecordingItem[]>(res);
}

export async function getRecording(id: string): Promise<RecordingItem> {
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}`);
  return parseJsonOrThrow<RecordingItem>(res);
}

export function uploadRecording(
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
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}`, { method: "DELETE" });
  return parseJsonOrThrow<void>(res);
}

export async function cancelRecording(id: string): Promise<void> {
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}/cancel`, { method: "POST" });
  await parseJsonOrThrow(res);
}

export async function retryRecording(id: string): Promise<void> {
  const res = await fetch(`/api/recordings/${encodeURIComponent(id)}/retry`, { method: "POST" });
  await parseJsonOrThrow(res);
}

export async function getTranscript(id: string): Promise<TranscriptResponse> {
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
  const res = await fetch(`/api/segments/${encodeURIComponent(segmentId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<Segment>(res);
}

export async function patchSpeaker(speakerId: string, name: string): Promise<Speaker> {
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
  const res = await fetch(`/api/recordings/${encodeURIComponent(recordingId)}/speakers`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ speakers }),
  });
  return parseJsonOrThrow<{ recording_id: string; speakers: Speaker[] }>(res);
}

export async function mergeSpeaker(speakerId: string, intoId: string): Promise<TranscriptResponse> {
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

export function getExportUrl(recordingId: string, format: ExportFormat, script: ScriptMode): string {
  return `/api/recordings/${encodeURIComponent(recordingId)}/export?format=${format}&script=${script}`;
}

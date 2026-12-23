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


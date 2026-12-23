export type LanguageMode = "auto" | "hi" | "en" | "hinglish";
export type ScriptMode = "mixed" | "roman";
export type ExportFormat = "txt" | "srt" | "json" | "md";
export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type JobStage = "prepare" | "transcribe" | "diarize" | "merge";

export interface JobRecord {
  id: string;
  recording_id: string;
  status: JobStatus;
  stage: JobStage | null;
  progress: number | null;
  cancel_requested: number;
  attempts: number;
  error: string | null;
  warning: string | null;
  asr_model: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  queue_position: number | null;
}

export interface RecordingItem {
  id: string;
  title: string;
  original_name: string;
  ext: string;
  size_bytes: number;
  duration_ms: number | null;
  language_mode: LanguageMode;
  min_speakers: number | null;
  max_speakers: number | null;
  created_at: string;
  speaker_count: number;
  job: JobRecord | null;
}

export interface Speaker {
  id: string;
  name: string;
}

export interface Segment {
  id: string;
  speaker_id: string;
  start_ms: number;
  end_ms: number;
  text: string;
  text_roman: string;
  revision: number;
}

export interface TranscriptResponse {
  recording_id: string;
  speakers: Speaker[];
  segments: Segment[];
}

export interface HealthResponse {
  status: "ok" | "setup_required";
  ffmpeg_present: boolean;
  gpu: { available: boolean; device_name: string | null };
  models_present: { asr: boolean; diarize: boolean };
  missing_models: string[];
  worker_heartbeat_age_s: number | null;
}

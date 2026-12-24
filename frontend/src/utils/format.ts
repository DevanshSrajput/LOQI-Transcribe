import type { JobRecord } from "../types";

export function formatDuration(ms: number | null): string {
  if (ms === null || ms < 0) return "—";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

export function formatJobStatus(job: JobRecord | null): string {
  if (!job) return "Unknown";
  if (job.status === "done") return "Done";
  if (job.status === "failed") return "Failed";
  if (job.status === "cancelled") return "Cancelled";
  if (job.status === "queued") {
    return job.queue_position ? `Queued (${ordinal(job.queue_position)})` : "Queued";
  }
  if (job.stage === "prepare") return "Preparing";
  if (job.stage === "transcribe") {
    const pct = job.progress !== null ? Math.round(job.progress * 100) : 0;
    return `Transcribing ${pct}%`;
  }
  if (job.stage === "diarize") return "Finding speakers";
  if (job.stage === "merge") return "Assembling";
  return "Running";
}

// High-contrast accessible badge styles (paired with text labels, never color alone)
const SPEAKER_STYLES = [
  "bg-blue-100 text-blue-900 border-blue-400 dark:bg-blue-950 dark:text-blue-100 dark:border-blue-600",
  "bg-emerald-100 text-emerald-900 border-emerald-400 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-600",
  "bg-amber-100 text-amber-950 border-amber-500 dark:bg-amber-950 dark:text-amber-100 dark:border-amber-600",
  "bg-purple-100 text-purple-900 border-purple-400 dark:bg-purple-950 dark:text-purple-100 dark:border-purple-600",
  "bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-950 dark:text-rose-100 dark:border-rose-600",
  "bg-cyan-100 text-cyan-900 border-cyan-400 dark:bg-cyan-950 dark:text-cyan-100 dark:border-cyan-600",
];

export function speakerBadgeClass(index: number): string {
  return SPEAKER_STYLES[index % SPEAKER_STYLES.length];
}

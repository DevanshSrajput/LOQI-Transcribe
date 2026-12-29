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

// High-contrast LOQI badge styles (always paired with speaker text labels)
const SPEAKER_STYLES = [
  "bg-[#eef0ff] text-[#2f46f5] border-[#2f46f5]/25 dark:bg-[#15182a] dark:text-[#8f9eff] dark:border-[#5c70ff]/35",
  "bg-[rgba(14,138,115,0.12)] text-[#0e8a73] border-[#0e8a73]/30 dark:bg-[rgba(47,230,176,0.12)] dark:text-[#2fe6b0] dark:border-[#2fe6b0]/35",
  "bg-[rgba(217,130,18,0.12)] text-[#a86209] border-[#d98212]/30 dark:bg-[rgba(255,176,32,0.13)] dark:text-[#ffb020] dark:border-[#ffb020]/35",
  "bg-[rgba(139,92,255,0.12)] text-[#6d3ae8] border-[#8b5cff]/30 dark:bg-[rgba(139,92,255,0.18)] dark:text-[#c4b5fd] dark:border-[#8b5cff]/40",
  "bg-[rgba(220,38,38,0.10)] text-[#c81e1e] border-[#dc2626]/25 dark:bg-[rgba(255,92,107,0.14)] dark:text-[#ff7a88] dark:border-[#ff6b7a]/35",
];

export function speakerBadgeClass(index: number): string {
  return SPEAKER_STYLES[index % SPEAKER_STYLES.length];
}

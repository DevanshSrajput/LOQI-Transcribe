import { useState } from "react";
import { cancelRecording, retryRecording } from "../api";
import type { JobStage, RecordingItem } from "../types";
import { ordinal } from "../utils/format";
import { ArrowLeftIcon, CheckIcon } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";

interface ProgressViewProps {
  recording: RecordingItem;
  onBack: () => void;
  onChanged: () => void;
}

const STEPS: { key: JobStage; label: string }[] = [
  { key: "prepare", label: "Preparing" },
  { key: "transcribe", label: "Transcribing" },
  { key: "diarize", label: "Finding speakers" },
  { key: "merge", label: "Assembling" },
];

export function ProgressView({ recording, onBack, onChanged }: ProgressViewProps) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const job = recording.job;

  const activeIndex = job?.stage ? STEPS.findIndex((s) => s.key === job.stage) : -1;
  const transcribePct =
    job?.stage === "transcribe" && job.progress !== null ? Math.round(job.progress * 100) : null;

  async function handleCancel() {
    setBusy(true);
    setActionError(null);
    try {
      await cancelRecording(recording.id);
      onChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel job.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRetry() {
    setBusy(true);
    setActionError(null);
    try {
      await retryRecording(recording.id);
      onChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not retry job.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ArrowLeftIcon />
              <span>Library</span>
            </button>
            <h1 className="text-lg font-semibold">{recording.title}</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {job?.status === "queued" && (
            <p
              role="status"
              aria-live="polite"
              className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
            >
              Queued{job.queue_position ? ` (${ordinal(job.queue_position)} in line)` : ""} — waiting for worker...
            </p>
          )}

          {transcribePct !== null && job?.status === "running" && (
            <div className="mb-5 space-y-1.5" role="status" aria-live="polite">
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Transcribing audio locally</span>
                <span className="tabular-nums">{transcribePct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
                  style={{ width: `${transcribePct}%` }}
                />
              </div>
            </div>
          )}

          <ol className="space-y-3">
            {STEPS.map((step, idx) => {
              const isDone = job?.status === "done" || (activeIndex > idx && job?.status === "running");
              const isCurrent = activeIndex === idx && job?.status === "running";
              const pct =
                isCurrent && step.key === "transcribe" && transcribePct !== null
                  ? ` ${transcribePct}%`
                  : "";
              return (
                <li
                  key={step.key}
                  className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
                    isCurrent
                      ? "border-blue-300 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-950/40"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={
                        isDone
                          ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white"
                          : isCurrent
                            ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white"
                            : "inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 text-xs text-slate-500 dark:border-slate-700"
                      }
                    >
                      {isDone ? <CheckIcon className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span className="text-sm font-medium">
                      {step.label}
                      {pct}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isDone ? "Complete" : isCurrent ? "In progress..." : "Pending"}
                  </span>
                </li>
              );
            })}
          </ol>

          {(job?.status === "failed" || job?.status === "cancelled") && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
            >
              <p className="font-semibold">
                {job.status === "cancelled" ? "Job cancelled" : "Transcription failed"}
              </p>
              {job.error && <p className="mt-1">{job.error}</p>}
            </div>
          )}

          {actionError && (
            <div role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
              {actionError}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            {(job?.status === "queued" || job?.status === "running") && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="min-h-[38px] rounded-lg border border-red-400 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-700 dark:text-red-400 dark:hover:bg-red-950"
              >
                {busy ? "Cancelling..." : "Cancel"}
              </button>
            )}
            {(job?.status === "failed" || job?.status === "cancelled") && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRetry}
                className="min-h-[38px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {busy ? "Retrying..." : "Retry"}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

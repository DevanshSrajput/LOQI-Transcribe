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
  { key: "prepare", label: "Preparing audio" },
  { key: "transcribe", label: "Transcribing speech" },
  { key: "diarize", label: "Finding speakers" },
  { key: "merge", label: "Assembling transcript" },
];

const WASM_STEPS: { key: JobStage; label: string }[] = [
  { key: "prepare", label: "Caching TinyASR model & decoding audio" },
  { key: "transcribe", label: "Transcribing on-device (TinyASR WASM)" },
  { key: "merge", label: "Saving transcript to device storage" },
];

export function ProgressView({ recording, onBack, onChanged }: ProgressViewProps) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const job = recording.job;

  const isWasm = Boolean(job?.asr_model?.startsWith("tinyasr"));
  const steps = isWasm ? WASM_STEPS : STEPS;
  const activeIndex = job?.stage ? steps.findIndex((s) => s.key === job.stage) : -1;
  const activePct = job?.progress !== null && job?.progress !== undefined ? Math.round(job.progress * 100) : null;
  const transcribePct =
    job?.stage === "transcribe" || (isWasm && job?.stage === "prepare") ? activePct : null;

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
      <header className="loqi-header">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.svg"
              alt="LOQI Transcribe logo"
              width={34}
              height={34}
              className="h-8.5 w-8.5 rounded-lg border border-[var(--border-default)]"
            />
            <button type="button" onClick={onBack} className="cf-btn cf-btn-ghost cf-btn-sm">
              <ArrowLeftIcon />
              <span>Library</span>
            </button>
            <h1 className="text-base font-semibold text-[var(--text-primary)]">
              {recording.title}
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10">
        <div className="cf-card">
          {job?.status === "queued" && (
            <p role="status" aria-live="polite" className="cf-badge cf-badge-coral mb-5">
              Queued{job.queue_position ? ` (${ordinal(job.queue_position)} in line)` : ""} — waiting for worker...
            </p>
          )}

          {transcribePct !== null && job?.status === "running" && (
            <div className="mb-6 space-y-2" role="status" aria-live="polite">
              <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Transcribing audio on local device</span>
                <span className="tabular-nums">{transcribePct}%</span>
              </div>
              <div className="cf-meter">
                <div className="cf-meter-fill" style={{ width: `${transcribePct}%` }} />
              </div>
            </div>
          )}

          <ol className="space-y-3">
            {steps.map((step, idx) => {
              const isDone =
                job?.status === "done" || (activeIndex > idx && job?.status === "running");
              const isCurrent = activeIndex === idx && job?.status === "running";
              const pct =
                isCurrent && (step.key === "transcribe" || (isWasm && step.key === "prepare")) && transcribePct !== null
                  ? ` · ${transcribePct}%`
                  : "";
              return (
                <li
                  key={step.key}
                  className={`cf-sec-link ${isDone ? "done" : isCurrent ? "active" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="cf-sec-num">
                      {isDone ? <CheckIcon className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span>
                      {step.label}
                      {pct}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {isDone ? "Complete" : isCurrent ? "Running..." : "Pending"}
                  </span>
                </li>
              );
            })}
          </ol>

          {(job?.status === "failed" || job?.status === "cancelled") && (
            <div role="alert" className="cf-alert cf-alert-error mt-6">
              <div>
                <p className="font-semibold">
                  {job.status === "cancelled" ? "Job cancelled" : "Transcription failed"}
                </p>
                {job.error && <p className="mt-1">{job.error}</p>}
              </div>
            </div>
          )}

          {actionError && (
            <div role="alert" className="cf-alert cf-alert-error mt-4">
              {actionError}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2.5">
            {(job?.status === "queued" || job?.status === "running") && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="cf-btn cf-btn-danger"
              >
                {busy ? "Cancelling..." : "Cancel"}
              </button>
            )}
            {(job?.status === "failed" || job?.status === "cancelled") && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRetry}
                className="cf-btn cf-btn-primary"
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

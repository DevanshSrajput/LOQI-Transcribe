import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import {
  deleteRecording,
  downloadExport,
  fetchHealth,
  getPreferredEngineMode,
  listRecordings,
  setPreferredEngineMode,
  type ActiveEngineMode,
} from "../api";
import type { ExportFormat, HealthResponse, RecordingItem } from "../types";
import { formatDate, formatDuration, formatJobStatus } from "../utils/format";
import {
  GITHUB_REPO_URL,
  GITHUB_ZIP_URL,
  formatStarCount,
  useGitHubStars,
} from "../utils/github";
import {
  ChevronDownIcon,
  DownloadIcon,
  GitHubIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
} from "./Icons";
import { ThemeToggle } from "./ThemeToggle";
import { UploadDialog } from "./UploadDialog";

interface LibraryViewProps {
  onOpenRecording: (id: string) => void;
  onHome?: () => void;
  initialUploadOpen?: boolean;
}

type StatusFilter = "all" | "done" | "active" | "failed";

const LANG_LABELS: Record<string, string> = {
  auto: "Auto",
  hi: "Hindi",
  en: "English",
  hinglish: "Hinglish",
};

export function LibraryView({
  onOpenRecording,
  onHome,
  initialUploadOpen = false,
}: LibraryViewProps) {
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [health, setHealth] = useState<(HealthResponse & { mode?: ActiveEngineMode; backend_reachable?: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(initialUploadOpen);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<RecordingItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [openExportId, setOpenExportId] = useState<string | null>(null);
  const kpiRef = useRef<HTMLElement>(null);
  const stars = useGitHubStars();
  const starLabel = formatStarCount(stars);

  useLayoutEffect(() => {
    const el = kpiRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(".cf-kpi", {
        opacity: 0,
        y: 12,
        duration: 0.42,
        stagger: 0.06,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, el);
    return () => ctx.revert();
  }, []);

  async function refresh() {
    try {
      const [recs, hp] = await Promise.all([listRecordings(), fetchHealth()]);
      setRecordings(recs);
      setHealth(hp);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recordings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialUploadOpen && window.location.search.includes("upload=1")) {
      window.history.replaceState({}, "", "/library");
    }
  }, [initialUploadOpen]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 2500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openExportId) return;
    const close = () => setOpenExportId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openExportId]);

  const stats = useMemo(() => {
    let done = 0;
    let active = 0;
    let totalMs = 0;
    for (const r of recordings) {
      if (r.duration_ms) totalMs += r.duration_ms;
      if (r.job?.status === "done") done += 1;
      else if (r.job?.status === "queued" || r.job?.status === "running") active += 1;
    }
    return { total: recordings.length, done, active, totalMs };
  }, [recordings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recordings.filter((r) => {
      if (q && !r.title.toLowerCase().includes(q) && !r.original_name.toLowerCase().includes(q)) {
        return false;
      }
      const st = r.job?.status;
      if (statusFilter === "done") return st === "done";
      if (statusFilter === "active") return st === "queued" || st === "running";
      if (statusFilter === "failed") return st === "failed" || st === "cancelled";
      return true;
    });
  }, [recordings, query, statusFilter]);

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteRecording(confirmDelete.id);
      setConfirmDelete(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const isBrowserMode = health?.mode === "browser";
  const workerOnline =
    health?.worker_heartbeat_age_s !== null &&
    health?.worker_heartbeat_age_s !== undefined &&
    health.worker_heartbeat_age_s <= 15;

  return (
    <div
      className="min-h-dvh"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0] || null;
        if (f) {
          setDroppedFile(f);
          setUploadOpen(true);
        }
      }}
    >
      <header className="loqi-header">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {onHome ? (
              <button
                type="button"
                onClick={onHome}
                className="shrink-0 rounded-xl border border-[var(--border-default)] p-0 shadow-xs transition hover:opacity-90"
                title="Back to Landing Page"
                aria-label="Back to Landing Page"
              >
                <img
                  src="/logo.svg"
                  alt="LOQI Transcribe logo"
                  width={40}
                  height={40}
                  className="block h-10 w-10 rounded-xl"
                />
              </button>
            ) : (
              <img
                src="/logo.svg"
                alt="LOQI Transcribe logo"
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border-default)] shadow-xs"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  LOQI Transcribe
                </h1>
                {health && (
                  <span
                    className={`cf-badge ${
                      isBrowserMode
                        ? "cf-badge-coral"
                        : health.status === "ok" && workerOnline
                          ? "cf-badge-teal"
                          : "cf-badge-amber"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {isBrowserMode
                      ? "On-Device WASM · TinyASR"
                      : health.status !== "ok"
                        ? "Setup needed"
                        : workerOnline
                          ? health.gpu.available
                            ? "GPU Ready · Offline"
                            : "CPU Ready · Offline"
                          : "Worker offline"}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {isBrowserMode
                  ? "Running locally in your browser · ~32 MB cached per language · zero server upload"
                  : "Local Hindi, English & Hinglish workspace"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {health?.backend_reachable && (
              <button
                type="button"
                onClick={() => {
                  const next = getPreferredEngineMode() === "browser" ? "auto" : "browser";
                  setPreferredEngineMode(next);
                  void refresh();
                }}
                className="cf-btn cf-btn-ghost cf-btn-sm"
                title="Switch between local GPU backend and on-device Browser WASM"
              >
                {isBrowserMode ? "Use GPU Backend" : "Use Browser WASM"}
              </button>
            )}
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cf-btn cf-btn-ghost cf-btn-sm lib-gh-pill"
              title="Download source code & star LOQI Transcribe on GitHub"
            >
              <GitHubIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Star</span>
              {starLabel && <span className="lib-gh-count">{starLabel}</span>}
            </a>
            <a
              href={GITHUB_ZIP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cf-btn cf-btn-ghost cf-btn-sm hidden md:inline-flex"
              title="Download ZIP for local GPU setup"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>Code</span>
            </a>
            {onHome && (
              <button
                type="button"
                onClick={onHome}
                className="cf-btn cf-btn-ghost cf-btn-sm"
              >
                Overview
              </button>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                setDroppedFile(null);
                setUploadOpen(true);
              }}
              className="cf-btn cf-btn-primary"
            >
              <UploadIcon />
              <span>Upload</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {isDragging && (
          <div role="status" className="lib-drop-overlay">
            <div className="lib-drop-card">
              <div className="cf-add-card-plus mx-auto">
                <UploadIcon className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-semibold text-[var(--text-primary)]">
                Release to transcribe locally
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Zero cloud upload — stays 100% on your device
              </p>
            </div>
          </div>
        )}

        {health && health.status === "setup_required" && (
          <div role="status" className="cf-alert cf-alert-amber">
            <div>
              <strong>Setup required:</strong>{" "}
              {!health.ffmpeg_present && "ffmpeg/ffprobe missing from PATH. "}
              {health.missing_models.length > 0 &&
                `Missing cached models: ${health.missing_models.join(", ")}. Run scripts/setup_models.py once while online.`}
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="cf-alert cf-alert-error">
            {error}
          </div>
        )}

        {/* Signature LOQI KPI Strip */}
        <section ref={kpiRef} aria-label="Library overview" className="cf-kpi-grid">
          <div className="cf-kpi cf-kpi-coral">
            <span className="cf-kpi-label">Total Recordings</span>
            <span className="cf-kpi-value">{stats.total}</span>
          </div>
          <div className="cf-kpi cf-kpi-teal">
            <span className="cf-kpi-label">Completed</span>
            <span className="cf-kpi-value">{stats.done}</span>
          </div>
          <div className="cf-kpi cf-kpi-white">
            <span className="cf-kpi-label">Active Queue</span>
            <span className="cf-kpi-value">{stats.active}</span>
          </div>
          <div className="cf-kpi cf-kpi-white">
            <span className="cf-kpi-label">Total Audio</span>
            <span className="cf-kpi-value">
              {stats.totalMs > 0 ? formatDuration(stats.totalMs) : "00:00"}
            </span>
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        {recordings.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <label htmlFor="library-search" className="sr-only">
                Search recordings
              </label>
              <input
                id="library-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search recordings..."
                className="cf-input pl-10"
              />
            </div>

            <div role="group" aria-label="Filter by status" className="cf-seg">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "done", label: "Done" },
                  { id: "active", label: "In Progress" },
                  { id: "failed", label: "Failed" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`cf-seg-item ${statusFilter === tab.id ? "active" : ""}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Local GPU & GitHub Callout Bar */}
        {isBrowserMode && (
          <div className="lib-oss-banner">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Want 10x faster transcription + speaker diarization?
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Download the free open-source GPU edition on GitHub — beginner-friendly README included. Please ⭐ star the repo if it helps!
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <a
                href={GITHUB_ZIP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="cf-btn cf-btn-secondary cf-btn-sm"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Download ZIP</span>
              </a>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="cf-btn cf-btn-primary cf-btn-sm"
              >
                <StarIcon className="h-3.5 w-3.5" filled />
                <span>Star on GitHub</span>
              </a>
            </div>
          </div>
        )}

        {/* Primary Table / Empty State */}
        {loading ? (
          <div className="cf-card py-12 text-center text-sm text-[var(--text-muted)]">
            Loading recordings...
          </div>
        ) : recordings.length === 0 ? (
          <div className="cf-add-card-lg">
            <div className="cf-add-card-plus">
              <UploadIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-lg font-semibold text-[var(--text-primary)]">
                Drop an audio file here. It stays on this computer.
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Upload a meeting, interview, or call up to 2 hours to transcribe and label speakers locally.
              </p>
            </div>
            <div className="cf-add-card-tags">
              <span>MP3</span>
              <span>WAV</span>
              <span>M4A</span>
              <span>AAC</span>
              <span>FLAC</span>
              <span>MP4</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDroppedFile(null);
                  setUploadOpen(true);
                }}
                className="cf-btn cf-btn-primary"
              >
                <UploadIcon />
                <span>Choose Audio File</span>
              </button>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="cf-btn cf-btn-secondary"
              >
                <GitHubIcon className="h-4 w-4" />
                <span>Get Local GPU Edition</span>
              </a>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="cf-card py-10 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No recordings match your filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
              className="cf-btn cf-btn-ghost cf-btn-sm mt-3"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="cf-table-card">
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th scope="col">Recording</th>
                    <th scope="col">Length</th>
                    <th scope="col">Date</th>
                    <th scope="col">Speakers</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((rec) => {
                    const statusLabel = formatJobStatus(rec.job);
                    const isDone = rec.job?.status === "done";
                    const isFailed =
                      rec.job?.status === "failed" || rec.job?.status === "cancelled";
                    const isActive =
                      rec.job?.status === "queued" || rec.job?.status === "running";

                    return (
                      <tr key={rec.id}>
                        <td>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenRecording(rec.id)}
                              className="text-left font-semibold text-[var(--text-primary)] hover:text-[var(--accent-coral)] hover:underline"
                            >
                              {rec.title}
                            </button>
                            <span className="cf-badge cf-badge-neutral">
                              {LANG_LABELS[rec.language_mode] ?? rec.language_mode}
                            </span>
                          </div>
                        </td>
                        <td>{formatDuration(rec.duration_ms)}</td>
                        <td className="whitespace-nowrap">{formatDate(rec.created_at)}</td>
                        <td>{isDone ? rec.speaker_count : "—"}</td>
                        <td>
                          <span
                            className={`cf-badge ${
                              isDone
                                ? "cf-badge-teal"
                                : isFailed
                                  ? "cf-badge-danger"
                                  : "cf-badge-coral"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-current"
                            />
                            {statusLabel}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenRecording(rec.id)}
                              className="cf-btn cf-btn-secondary cf-btn-sm"
                            >
                              {isDone ? "Open" : "Status"}
                            </button>

                            {isDone && (
                              <div className="relative" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  aria-expanded={openExportId === rec.id}
                                  aria-haspopup="menu"
                                  aria-label={`Export ${rec.title}`}
                                  onClick={() =>
                                    setOpenExportId((cur) => (cur === rec.id ? null : rec.id))
                                  }
                                  className="cf-btn cf-btn-ghost cf-btn-sm"
                                >
                                  <DownloadIcon className="h-3.5 w-3.5" />
                                  <span>Export</span>
                                  <ChevronDownIcon className="h-3.5 w-3.5" />
                                </button>

                                {openExportId === rec.id && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 z-30 mt-1.5 w-44 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-surface-elevated)] py-1.5 shadow-xl"
                                  >
                                    {(["txt", "srt", "json", "md"] as ExportFormat[]).map(
                                      (fmt) => (
                                        <button
                                          key={fmt}
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setOpenExportId(null);
                                            void downloadExport(rec.id, fmt, "mixed");
                                          }}
                                          className="block w-full px-4 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                                        >
                                          {fmt.toUpperCase()} (Mixed)
                                        </button>
                                      ),
                                    )}
                                    <div className="my-1 border-t border-[var(--border-default)]" />
                                    {(["txt", "srt"] as ExportFormat[]).map((fmt) => (
                                      <button
                                        key={`roman-${fmt}`}
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenExportId(null);
                                          void downloadExport(rec.id, fmt, "roman");
                                        }}
                                        className="block w-full px-4 py-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                                      >
                                        {fmt.toUpperCase()} (Roman)
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={isActive}
                              onClick={() => setConfirmDelete(rec)}
                              aria-label={`Delete ${rec.title}`}
                              title={isActive ? "Cancel active job before deleting" : "Delete"}
                              className="cf-icon-btn text-[var(--accent-danger)] disabled:opacity-40"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <UploadDialog
        open={uploadOpen}
        initialFile={droppedFile}
        onClose={() => setUploadOpen(false)}
        onUploaded={(rec) => {
          setUploadOpen(false);
          onOpenRecording(rec.id);
        }}
      />

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="cf-modal-backdrop"
        >
          <div className="cf-modal max-w-md">
            <h2 id="delete-dialog-title" className="text-lg font-semibold text-[var(--text-primary)]">
              Delete &ldquo;{confirmDelete.title}&rdquo;?
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              The audio file and transcript for <strong>{confirmDelete.title}</strong> will be
              removed for good. This cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="cf-btn cf-btn-ghost"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="cf-btn cf-btn-danger"
              >
                {deleting ? "Deleting..." : "Delete for good"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

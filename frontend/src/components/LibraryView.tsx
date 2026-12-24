import { useEffect, useMemo, useState } from "react";
import { deleteRecording, fetchHealth, getExportUrl, listRecordings } from "../api";
import type { ExportFormat, HealthResponse, RecordingItem } from "../types";
import { formatDate, formatDuration, formatJobStatus } from "../utils/format";
import {
  BrandWaveIcon,
  ChevronDownIcon,
  DownloadIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
} from "./Icons";
import { ThemeToggle } from "./ThemeToggle";
import { UploadDialog } from "./UploadDialog";

interface LibraryViewProps {
  onOpenRecording: (id: string) => void;
}

type StatusFilter = "all" | "done" | "active" | "failed";

const LANG_LABELS: Record<string, string> = {
  auto: "Auto",
  hi: "Hindi",
  en: "English",
  hinglish: "Hinglish",
};

export function LibraryView({ onOpenRecording }: LibraryViewProps) {
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<RecordingItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [openExportId, setOpenExportId] = useState<string | null>(null);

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
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <BrandWaveIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight">LOQI Transcribe</h1>
                {health && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      health.status === "ok" && workerOnline
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        health.status === "ok" && workerOnline ? "bg-emerald-600" : "bg-amber-500"
                      }`}
                    />
                    {health.status !== "ok"
                      ? "Setup needed"
                      : workerOnline
                        ? health.gpu.available
                          ? "GPU Ready · Offline"
                          : "CPU Ready · Offline"
                        : "Worker offline"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Local Hindi, English &amp; Hinglish workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                setDroppedFile(null);
                setUploadOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <UploadIcon />
              <span>Upload</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {isDragging && (
          <div
            role="status"
            className="rounded-xl border-2 border-dashed border-blue-600 bg-blue-50 p-6 text-center text-sm font-medium text-blue-900 dark:bg-blue-950/70 dark:text-blue-100"
          >
            Drop your audio or video file anywhere to transcribe locally.
          </div>
        )}

        {health && health.status === "setup_required" && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
          >
            <strong>Setup required:</strong>{" "}
            {!health.ffmpeg_present && "ffmpeg/ffprobe missing from PATH. "}
            {health.missing_models.length > 0 &&
              `Missing cached models: ${health.missing_models.join(", ")}. Run scripts/setup_models.py once while online.`}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
          >
            {error}
          </div>
        )}

        {/* Compact Summary Strip */}
        <section aria-label="Library overview" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Recordings</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{stats.total}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Completed</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.done}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Active / Queued</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-blue-700 dark:text-blue-400">
              {stats.active}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Total Audio</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {stats.totalMs > 0 ? formatDuration(stats.totalMs) : "00:00"}
            </p>
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        {recordings.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="library-search" className="sr-only">
                Search recordings
              </label>
              <input
                id="library-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search recordings..."
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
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
                  className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                    statusFilter === tab.id
                      ? "border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/70 dark:text-blue-200"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Primary Data Table */}
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading recordings...
          </div>
        ) : recordings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <UploadIcon className="h-5 w-5" />
            </div>
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Drop an audio file here. It stays on this computer.
            </p>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Supports mp3, wav, m4a, aac, ogg, opus, flac, mp4, and webm up to 2 hours.
            </p>
            <button
              type="button"
              onClick={() => {
                setDroppedFile(null);
                setUploadOpen(true);
              }}
              className="mt-5 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <UploadIcon />
              <span>Choose Audio File</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No recordings match your filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
              className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Recording
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Length
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Speakers
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((rec) => {
                  const statusLabel = formatJobStatus(rec.job);
                  const isDone = rec.job?.status === "done";
                  const isFailed = rec.job?.status === "failed" || rec.job?.status === "cancelled";
                  const isActive =
                    rec.job?.status === "queued" || rec.job?.status === "running";

                  return (
                    <tr
                      key={rec.id}
                      className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenRecording(rec.id)}
                            className="min-h-[28px] text-left font-medium text-slate-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                          >
                            {rec.title}
                          </button>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {LANG_LABELS[rec.language_mode] ?? rec.language_mode}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDuration(rec.duration_ms)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {formatDate(rec.created_at)}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-slate-300">
                        {isDone ? rec.speaker_count : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isDone
                              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : isFailed
                                ? "bg-red-50 text-red-800 dark:bg-red-950/70 dark:text-red-300"
                                : "bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              isDone
                                ? "bg-emerald-600"
                                : isFailed
                                  ? "bg-red-600"
                                  : "bg-blue-600"
                            }`}
                          />
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenRecording(rec.id)}
                            className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {isDone ? "Open" : "Status"}
                          </button>

                          {isDone && (
                            <div
                              className="relative"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-expanded={openExportId === rec.id}
                                aria-haspopup="menu"
                                aria-label={`Export ${rec.title}`}
                                onClick={() =>
                                  setOpenExportId((cur) => (cur === rec.id ? null : rec.id))
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <DownloadIcon className="h-3.5 w-3.5" />
                                <span>Export</span>
                                <ChevronDownIcon className="h-3.5 w-3.5" />
                              </button>

                              {openExportId === rec.id && (
                                <div
                                  role="menu"
                                  className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                                >
                                  {(["txt", "srt", "json", "md"] as ExportFormat[]).map((fmt) => (
                                    <a
                                      key={fmt}
                                      role="menuitem"
                                      href={getExportUrl(rec.id, fmt, "mixed")}
                                      download
                                      onClick={() => setOpenExportId(null)}
                                      className="block px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                                    >
                                      Download {fmt.toUpperCase()} (Mixed)
                                    </a>
                                  ))}
                                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                                  {(["txt", "srt"] as ExportFormat[]).map((fmt) => (
                                    <a
                                      key={`roman-${fmt}`}
                                      role="menuitem"
                                      href={getExportUrl(rec.id, fmt, "roman")}
                                      download
                                      onClick={() => setOpenExportId(null)}
                                      className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                    >
                                      Download {fmt.toUpperCase()} (Roman)
                                    </a>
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
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md border border-slate-300 text-red-700 hover:bg-red-50 disabled:opacity-40 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h2 id="delete-dialog-title" className="text-lg font-semibold">
              Delete &ldquo;{confirmDelete.title}&rdquo;?
            </h2>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
              The audio file and transcript for <strong>{confirmDelete.title}</strong> will be
              removed for good. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="min-h-[36px] rounded-lg border border-slate-300 px-4 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[36px] rounded-lg bg-red-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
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

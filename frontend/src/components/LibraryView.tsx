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


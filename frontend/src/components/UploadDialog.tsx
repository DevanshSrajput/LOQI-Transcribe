import { useEffect, useRef, useState } from "react";
import { uploadRecording } from "../api";
import type { LanguageMode, RecordingItem } from "../types";
import { loadSpeakerPresets } from "../utils/speakerPresets";
import { CloseIcon } from "./Icons";

interface UploadDialogProps {
  open: boolean;
  initialFile: File | null;
  onClose: () => void;
  onUploaded: (rec: RecordingItem) => void;
}

function defaultTitleFromFile(file: File | null): string {
  if (!file) return "";
  return file.name.replace(/\.[^.]+$/, "");
}

export function UploadDialog({ open, initialFile, onClose, onUploaded }: UploadDialogProps) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [title, setTitle] = useState<string>(defaultTitleFromFile(initialFile));
  const [languageMode, setLanguageMode] = useState<LanguageMode>("auto");
  const [speakerMode, setSpeakerMode] = useState<"detect" | "manual">("detect");
  const [minSpeakers, setMinSpeakers] = useState<string>("2");
  const [maxSpeakers, setMaxSpeakers] = useState<string>("4");
  const [speakerNames, setSpeakerNames] = useState<string>("");
  const [presets] = useState(() => loadSpeakerPresets());
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setFile(initialFile);
      setTitle(defaultTitleFromFile(initialFile));
      setError(null);
      setProgress(0);
      setUploading(false);
      setSpeakerNames("");
    }
  }, [open, initialFile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !uploading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, uploading, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select an audio or video file.");
      return;
    }
    const minVal = speakerMode === "manual" ? Number.parseInt(minSpeakers, 10) : undefined;
    const maxVal = speakerMode === "manual" ? Number.parseInt(maxSpeakers, 10) : undefined;
    if (speakerMode === "manual") {
      if (!minVal || minVal < 1 || !maxVal || maxVal < minVal) {
        setError("Speaker bounds must satisfy 1 <= min <= max.");
        return;
      }
    }

    setUploading(true);
    setError(null);
    setProgress(0);
    try {
      const rec = await uploadRecording(
        {
          file,
          title,
          languageMode,
          minSpeakers: minVal,
          maxSpeakers: maxVal,
          speakerNames,
        },
        (frac) => setProgress(frac),
      );
      onUploaded(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-dialog-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-300 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="upload-dialog-title" className="text-lg font-semibold">
            Upload recording
          </h2>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Close upload dialog"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="upload-file" className="mb-1 block text-sm font-medium">
              Audio / Video file
            </label>
            <input
              ref={fileInputRef}
              id="upload-file"
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.mp4,.webm"
              required
              disabled={uploading}
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                if (picked && !title.trim()) {
                  setTitle(defaultTitleFromFile(picked));
                } else if (picked) {
                  setTitle(defaultTitleFromFile(picked));
                }
              }}
              className="block w-full cursor-pointer rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Supported: mp3, wav, m4a, aac, ogg, opus, flac, mp4, webm (up to 2 hours / 2 GB).
            </p>
          </div>

          <div>
            <label htmlFor="upload-title" className="mb-1 block text-sm font-medium">
              Title
            </label>
            <input
              id="upload-title"
              type="text"
              value={title}
              disabled={uploading}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Recording title"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="upload-language" className="mb-1 block text-sm font-medium">
                Language
              </label>
              <select
                id="upload-language"
                value={languageMode}
                disabled={uploading}
                onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
                className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="auto">Auto</option>
                <option value="hi">Hindi</option>
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
              </select>
            </div>

            <div>
              <label htmlFor="upload-speakers-mode" className="mb-1 block text-sm font-medium">
                Speakers
              </label>
              <select
                id="upload-speakers-mode"
                value={speakerMode}
                disabled={uploading}
                onChange={(e) => setSpeakerMode(e.target.value as "detect" | "manual")}
                className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="detect">Detect automatically</option>
                <option value="manual">Specify min / max</option>
              </select>
            </div>
          </div>

          {speakerMode === "manual" && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="upload-min-speakers" className="mb-1 block text-sm font-medium">
                  Min speakers
                </label>
                <input
                  id="upload-min-speakers"
                  type="number"
                  min={1}
                  value={minSpeakers}
                  disabled={uploading}
                  onChange={(e) => setMinSpeakers(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="upload-max-speakers" className="mb-1 block text-sm font-medium">
                  Max speakers
                </label>
                <input
                  id="upload-max-speakers"
                  type="number"
                  min={1}
                  value={maxSpeakers}
                  disabled={uploading}
                  onChange={(e) => setMaxSpeakers(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="upload-speaker-names" className="mb-1 block text-sm font-medium">
              Speaker names (optional)
            </label>
            <input
              id="upload-speaker-names"
              type="text"
              value={speakerNames}
              disabled={uploading}
              onChange={(e) => setSpeakerNames(e.target.value)}
              placeholder="e.g. SalesPerson, Customer"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-600 dark:text-slate-400">Presets:</span>
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={uploading}
                  onClick={() => setSpeakerNames(p.names.join(", "))}
                  className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {p.names.join(", ")}
                </button>
              ))}
            </div>
          </div>

          {uploading && (
            <div role="status" aria-live="polite" className="space-y-1">
              <div className="flex justify-between text-xs font-medium">
                <span>Copying file to local workspace...</span>
                <span>{Math.round(progress * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-blue-600 transition-all dark:bg-blue-500"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="min-h-[38px] rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !file}
              className="min-h-[38px] rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {uploading ? "Uploading..." : "Start"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

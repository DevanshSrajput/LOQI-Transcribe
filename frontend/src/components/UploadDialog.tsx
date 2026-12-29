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
      className="cf-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-dialog-title"
    >
      <div className="cf-modal">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="upload-dialog-title" className="text-lg font-semibold text-[var(--text-primary)]">
              Upload recording
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Stays 100% local on your machine
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Close upload dialog"
            className="cf-icon-btn"
          >
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="upload-file" className="cf-label">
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
                if (picked) {
                  setTitle(defaultTitleFromFile(picked));
                }
              }}
              className="cf-input flex items-center py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[var(--tint-coral)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[var(--accent-coral)]"
            />
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              mp3, wav, m4a, aac, ogg, opus, flac, mp4, webm (up to 2 hours / 2 GB).
            </p>
          </div>

          <div>
            <label htmlFor="upload-title" className="cf-label">
              Title
            </label>
            <input
              id="upload-title"
              type="text"
              value={title}
              disabled={uploading}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Recording title"
              className="cf-input"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="upload-language" className="cf-label">
                Language
              </label>
              <select
                id="upload-language"
                value={languageMode}
                disabled={uploading}
                onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
                className="cf-select w-full"
              >
                <option value="auto">Auto</option>
                <option value="hi">Hindi</option>
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
              </select>
            </div>

            <div>
              <label htmlFor="upload-speakers-mode" className="cf-label">
                Speakers
              </label>
              <select
                id="upload-speakers-mode"
                value={speakerMode}
                disabled={uploading}
                onChange={(e) => setSpeakerMode(e.target.value as "detect" | "manual")}
                className="cf-select w-full"
              >
                <option value="detect">Detect automatically</option>
                <option value="manual">Specify min / max</option>
              </select>
            </div>
          </div>

          {speakerMode === "manual" && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="upload-min-speakers" className="cf-label">
                  Min speakers
                </label>
                <input
                  id="upload-min-speakers"
                  type="number"
                  min={1}
                  value={minSpeakers}
                  disabled={uploading}
                  onChange={(e) => setMinSpeakers(e.target.value)}
                  className="cf-input"
                />
              </div>
              <div>
                <label htmlFor="upload-max-speakers" className="cf-label">
                  Max speakers
                </label>
                <input
                  id="upload-max-speakers"
                  type="number"
                  min={1}
                  value={maxSpeakers}
                  disabled={uploading}
                  onChange={(e) => setMaxSpeakers(e.target.value)}
                  className="cf-input"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="upload-speaker-names" className="cf-label">
              Speaker names (optional)
            </label>
            <input
              id="upload-speaker-names"
              type="text"
              value={speakerNames}
              disabled={uploading}
              onChange={(e) => setSpeakerNames(e.target.value)}
              placeholder="e.g. SalesPerson, Customer"
              className="cf-input"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">Presets:</span>
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={uploading}
                  onClick={() => setSpeakerNames(p.names.join(", "))}
                  className="cf-btn cf-btn-secondary h-7 px-3 text-xs"
                >
                  {p.names.join(", ")}
                </button>
              ))}
            </div>
          </div>

          {uploading && (
            <div role="status" aria-live="polite" className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Copying file to local workspace...</span>
                <span className="tabular-nums">{Math.round(progress * 100)}%</span>
              </div>
              <div className="cf-meter">
                <div
                  className="cf-meter-fill"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="cf-alert cf-alert-error">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="cf-btn cf-btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !file}
              className="cf-btn cf-btn-primary"
            >
              {uploading ? "Uploading..." : "Start"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

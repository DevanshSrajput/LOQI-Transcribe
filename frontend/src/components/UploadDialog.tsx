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


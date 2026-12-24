import { useEffect, useMemo, useState } from "react";
import { batchPatchSpeakers } from "../api";
import type { Segment, Speaker } from "../types";
import {
  deleteCustomPreset,
  loadSpeakerPresets,
  saveCustomPreset,
  type SpeakerPreset,
} from "../utils/speakerPresets";
import { CloseIcon, SwapIcon } from "./Icons";

interface RenameSpeakersDialogProps {
  open: boolean;
  recordingId: string;
  speakers: Speaker[];
  segments: Segment[];
  onClose: () => void;
  onSaved: (speakers: Speaker[]) => void;
}

export function RenameSpeakersDialog({
  open,
  recordingId,
  speakers,
  segments,
  onClose,
  onSaved,
}: RenameSpeakersDialogProps) {
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [presets, setPresets] = useState<SpeakerPreset[]>(() => loadSpeakerPresets());
  const [newPresetLabel, setNewPresetLabel] = useState("");
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, string> = {};
    for (const spk of speakers) {
      initial[spk.id] = spk.name;
    }
    setDraftNames(initial);
    setPresets(loadSpeakerPresets());
    setError(null);
    setShowSavePreset(false);
    setNewPresetLabel("");
  }, [open, speakers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saving, onClose]);

  const firstLineBySpeaker = useMemo(() => {
    const map = new Map<string, string>();
    for (const seg of segments) {
      if (!map.has(seg.speaker_id) && seg.text.trim()) {
        map.set(seg.speaker_id, seg.text.trim());
      }
    }
    return map;
  }, [segments]);

  if (!open) return null;

  function applyPreset(names: string[]) {
    setDraftNames((prev) => {
      const next = { ...prev };
      speakers.forEach((spk, idx) => {
        if (idx < names.length && names[idx].trim()) {
          next[spk.id] = names[idx].trim();
        }
      });
      return next;
    });
  }

  function swapFirstTwo() {
    if (speakers.length < 2) return;
    const first = speakers[0].id;
    const second = speakers[1].id;
    setDraftNames((prev) => ({
      ...prev,
      [first]: prev[second] ?? speakers[1].name,
      [second]: prev[first] ?? speakers[0].name,
    }));
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    const updates = speakers.map((spk) => ({
      id: spk.id,
      name: (draftNames[spk.id] ?? spk.name).trim(),
    }));
    if (updates.some((u) => !u.name)) {
      setError("All speaker names must be non-empty.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await batchPatchSpeakers(recordingId, updates);
      onSaved(res.speakers);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save speaker names.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rename-speakers-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-300 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="rename-speakers-title" className="text-lg font-semibold">
            Rename Speakers
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close rename speakers dialog"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mb-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Quick Presets
            </span>
            <div className="flex items-center gap-2">
              {speakers.length >= 2 && (
                <button
                  type="button"
                  onClick={swapFirstTwo}
                  className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <SwapIcon className="h-3.5 w-3.5" />
                  <span>Swap 1 &amp; 2</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSavePreset((v) => !v)}
                className="min-h-[28px] rounded border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                + Save preset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <span
                key={preset.id}
                className="inline-flex items-center rounded border border-slate-300 bg-white text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => applyPreset(preset.names)}
                  className="px-2.5 py-1 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {preset.label}
                </button>
                {!preset.builtin && (
                  <button
                    type="button"
                    aria-label={`Remove preset ${preset.label}`}
                    onClick={() => setPresets(deleteCustomPreset(preset.id))}
                    className="inline-flex items-center border-l border-slate-300 px-1.5 py-1 text-slate-500 hover:text-red-600 dark:border-slate-700"
                  >
                    <CloseIcon className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          {showSavePreset && (
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newPresetLabel}
                onChange={(e) => setNewPresetLabel(e.target.value)}
                placeholder="Preset name (e.g. Support Call)"
                aria-label="New preset name"
                className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  const orderedNames = speakers.map((s) => (draftNames[s.id] ?? s.name).trim());
                  setPresets(saveCustomPreset(newPresetLabel, orderedNames));
                  setNewPresetLabel("");
                  setShowSavePreset(false);
                }}
                className="rounded bg-blue-700 px-3 py-1 text-xs font-medium text-white"
              >
                Save
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveAll} className="space-y-3">
          {speakers.map((spk, idx) => {
            const sample = firstLineBySpeaker.get(spk.id);
            return (
              <div
                key={spk.id}
                className="rounded-md border border-slate-200 p-3 dark:border-slate-800"
              >
                <div className="flex items-center gap-3">
                  <label
                    htmlFor={`rename-spk-${spk.id}`}
                    className="w-24 shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-400"
                  >
                    Speaker {idx + 1}
                  </label>
                  <input
                    id={`rename-spk-${spk.id}`}
                    type="text"
                    required
                    value={draftNames[spk.id] ?? spk.name}
                    disabled={saving}
                    onChange={(e) =>
                      setDraftNames((prev) => ({ ...prev, [spk.id]: e.target.value }))
                    }
                    className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                {sample && (
                  <p className="devanagari-text mt-1.5 truncate pl-27 text-xs text-slate-600 dark:text-slate-400">
                    First line: &ldquo;{sample}&rdquo;
                  </p>
                )}
              </div>
            );
          })}

          {error && (
            <div
              role="alert"
              className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[36px] rounded-md border border-slate-300 px-4 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[36px] rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {saving ? "Saving..." : "Save All"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

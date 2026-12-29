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
      className="cf-modal-backdrop"
    >
      <div className="cf-modal">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="rename-speakers-title" className="text-lg font-semibold text-[var(--text-primary)]">
              Rename Speakers
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Preview each speaker&apos;s opening line or apply a preset
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close rename speakers dialog"
            className="cf-icon-btn"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mb-4 space-y-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Quick Presets
            </span>
            <div className="flex items-center gap-2">
              {speakers.length >= 2 && (
                <button
                  type="button"
                  onClick={swapFirstTwo}
                  className="cf-btn cf-btn-ghost h-7 px-3 text-xs"
                >
                  <SwapIcon className="h-3.5 w-3.5" />
                  <span>Swap 1 &amp; 2</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSavePreset((v) => !v)}
                className="cf-btn cf-btn-secondary h-7 px-3 text-xs"
              >
                + Save preset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <span
                key={preset.id}
                className="inline-flex items-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs"
              >
                <button
                  type="button"
                  onClick={() => applyPreset(preset.names)}
                  className="px-3 py-1 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  {preset.label}
                </button>
                {!preset.builtin && (
                  <button
                    type="button"
                    aria-label={`Remove preset ${preset.label}`}
                    onClick={() => setPresets(deleteCustomPreset(preset.id))}
                    className="inline-flex items-center border-l border-[var(--border-default)] px-2 py-1 text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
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
                className="cf-input h-9 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const orderedNames = speakers.map((s) => (draftNames[s.id] ?? s.name).trim());
                  setPresets(saveCustomPreset(newPresetLabel, orderedNames));
                  setNewPresetLabel("");
                  setShowSavePreset(false);
                }}
                className="cf-btn cf-btn-primary cf-btn-sm"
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
                className="rounded-2xl border border-[var(--border-default)] bg-[var(--card-bg)] p-3.5"
              >
                <div className="flex items-center gap-3">
                  <label
                    htmlFor={`rename-spk-${spk.id}`}
                    className="w-24 shrink-0 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]"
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
                    className="cf-input h-9 text-sm"
                  />
                </div>
                {sample && (
                  <p className="devanagari-text mt-1.5 truncate pl-27 text-xs text-[var(--text-muted)]">
                    First line: &ldquo;{sample}&rdquo;
                  </p>
                )}
              </div>
            );
          })}

          {error && (
            <div role="alert" className="cf-alert cf-alert-error">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="cf-btn cf-btn-ghost"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="cf-btn cf-btn-primary">
              {saving ? "Saving..." : "Save All"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiClientError,
  downloadExport,
  getTranscript,
  mergeSpeaker,
  patchSegment,
  patchSpeaker,
  resolveAudioUrl,
} from "../api";
import type { RecordingItem, ScriptMode, Segment, Speaker } from "../types";
import { formatDuration, speakerBadgeClass } from "../utils/format";
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  DownloadIcon,
  MergeIcon,
  PlayIcon,
  SearchIcon,
  UsersIcon,
} from "./Icons";
import { RenameSpeakersDialog } from "./RenameSpeakersDialog";
import { ThemeToggle } from "./ThemeToggle";
import { WaveformPlayer, type WaveformPlayerHandle } from "./WaveformPlayer";

interface TranscriptEditorProps {
  recording: RecordingItem;
  onBack: () => void;
}

type SaveState = "idle" | "saving" | "failed" | "conflict";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function TranscriptEditor({ recording, onBack }: TranscriptEditorProps) {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [audioUrl, setAudioUrl] = useState<string>("");
  const [segments, setSegments] = useState<Segment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [script, setScript] = useState<ScriptMode>("mixed");
  const [exportOpen, setExportOpen] = useState(false);

  const [lineQuery, setLineQuery] = useState("");
  const [filterSpeakerId, setFilterSpeakerId] = useState<string>("all");

  const [currentMs, setCurrentMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [userScrolledAway, setUserScrolledAway] = useState(false);

  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [saveStateById, setSaveStateById] = useState<Record<string, SaveState>>({});

  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [speakerDraftName, setSpeakerDraftName] = useState("");
  const [mergeSource, setMergeSource] = useState<Speaker | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<string>("");
  const [renameAllOpen, setRenameAllOpen] = useState(false);

  const [speakerMenuSegId, setSpeakerMenuSegId] = useState<string | null>(null);
  const [newSpeakerName, setNewSpeakerName] = useState("");

  const playerRef = useRef<WaveformPlayerHandle>(null);
  const lineRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const autoScrollingRef = useRef(false);

  const loadTranscript = useCallback(async () => {
    try {
      const tr = await getTranscript(recording.id);
      setSpeakers(tr.speakers);
      setSegments(tr.segments);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load transcript.");
    } finally {
      setLoading(false);
    }
  }, [recording.id]);

  useEffect(() => {
    void loadTranscript();
  }, [loadTranscript]);

  useEffect(() => {
    let active = true;
    let revokeTarget: string | null = null;
    void resolveAudioUrl(recording.id).then((res) => {
      if (!active) {
        if (res.revoke && res.url) URL.revokeObjectURL(res.url);
        return;
      }
      revokeTarget = res.revoke ? res.url : null;
      setAudioUrl(res.url);
    });
    return () => {
      active = false;
      if (revokeTarget) URL.revokeObjectURL(revokeTarget);
    };
  }, [recording.id]);

  useEffect(() => {
    if (!exportOpen && !speakerMenuSegId) return;
    const closeMenus = () => {
      setExportOpen(false);
      setSpeakerMenuSegId(null);
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, [exportOpen, speakerMenuSegId]);

  const speakerIndexMap = useMemo(() => {
    const map = new Map<string, { speaker: Speaker; index: number }>();
    speakers.forEach((s, idx) => map.set(s.id, { speaker: s, index: idx }));
    return map;
  }, [speakers]);

  const visibleSegments = useMemo(() => {
    const q = lineQuery.trim().toLowerCase();
    return segments.filter((seg) => {
      if (filterSpeakerId !== "all" && seg.speaker_id !== filterSpeakerId) return false;
      if (q) {
        const text = (script === "roman" ? seg.text_roman : seg.text).toLowerCase();
        return text.includes(q);
      }
      return true;
    });
  }, [segments, filterSpeakerId, lineQuery, script]);

  const activeSegmentId = useMemo(() => {
    if (segments.length === 0) return null;
    const hit = segments.find((s) => currentMs >= s.start_ms && currentMs <= s.end_ms);
    return hit ? hit.id : null;
  }, [segments, currentMs]);

  useEffect(() => {
    if (!isPlaying || !activeSegmentId || userScrolledAway) return;
    const el = lineRefs.current[activeSegmentId];
    if (!el) return;
    autoScrollingRef.current = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = window.setTimeout(() => {
      autoScrollingRef.current = false;
    }, 350);
    return () => window.clearTimeout(t);
  }, [activeSegmentId, isPlaying, userScrolledAway]);

  useEffect(() => {
    const onScroll = () => {
      if (!autoScrollingRef.current && isPlaying) {
        setUserScrolledAway(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isPlaying]);

  const commitLineEdit = useCallback(async (seg: Segment, nextText: string) => {
    const trimmed = nextText.trim();
    if (!trimmed || trimmed === seg.text) {
      setEditingSegId(null);
      return;
    }
    setSaveStateById((prev) => ({ ...prev, [seg.id]: "saving" }));
    try {
      const updated = await patchSegment(seg.id, {
        text: trimmed,
        revision: seg.revision,
      });
      setSegments((prev) => prev.map((s) => (s.id === seg.id ? updated : s)));
      setSaveStateById((prev) => ({ ...prev, [seg.id]: "idle" }));
      setEditingSegId(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setSaveStateById((prev) => ({ ...prev, [seg.id]: "conflict" }));
      } else {
        setSaveStateById((prev) => ({ ...prev, [seg.id]: "failed" }));
      }
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || editingSegId !== null) return;
      if (e.key === "Escape") {
        setExportOpen(false);
        setSpeakerMenuSegId(null);
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        playerRef.current?.togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        playerRef.current?.seekRelativeSec(-5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        playerRef.current?.seekRelativeSec(5);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(Math.max(0, visibleSegments.length - 1), i + 1));
      } else if (e.key === "Enter" && script === "mixed") {
        const target = visibleSegments[selectedIndex];
        if (target) {
          e.preventDefault();
          setEditingSegId(target.id);
          setDraftText(target.text);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingSegId, script, visibleSegments, selectedIndex]);

  async function handleRenameSpeaker(speaker: Speaker) {
    const trimmed = speakerDraftName.trim();
    setEditingSpeakerId(null);
    if (!trimmed || trimmed === speaker.name) return;
    try {
      const updated = await patchSpeaker(speaker.id, trimmed);
      setSpeakers((prev) => prev.map((s) => (s.id === speaker.id ? updated : s)));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not rename speaker.");
    }
  }

  async function handleConfirmMerge() {
    if (!mergeSource || !mergeTargetId) return;
    try {
      const tr = await mergeSpeaker(mergeSource.id, mergeTargetId);
      setSpeakers(tr.speakers);
      setSegments(tr.segments);
      setMergeSource(null);
      setMergeTargetId("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Merge failed.");
    }
  }

  async function handleMoveSegmentSpeaker(
    seg: Segment,
    options: { speakerId?: string; newSpeaker?: string },
  ) {
    setSpeakerMenuSegId(null);
    setNewSpeakerName("");
    try {
      await patchSegment(seg.id, {
        speaker_id: options.speakerId,
        new_speaker: options.newSpeaker,
        revision: seg.revision,
      });
      await loadTranscript();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not update speaker.");
    }
  }

  return (
    <div className="min-h-dvh pb-28">
      <header className="loqi-header">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.svg"
              alt="LOQI Transcribe logo"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-xl border border-[var(--border-default)]"
            />
            <button type="button" onClick={onBack} className="cf-btn cf-btn-ghost cf-btn-sm">
              <ArrowLeftIcon />
              <span>Library</span>
            </button>
            <div>
              <h1 className="text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                {recording.title}
              </h1>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {formatDuration(recording.duration_ms)} · {segments.length} lines ·{" "}
                {speakers.length} {speakers.length === 1 ? "speaker" : "speakers"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Script mode" className="cf-seg">
              <button
                type="button"
                aria-pressed={script === "mixed"}
                onClick={() => setScript("mixed")}
                className={`cf-seg-item ${script === "mixed" ? "active" : ""}`}
              >
                Mixed
              </button>
              <button
                type="button"
                aria-pressed={script === "roman"}
                onClick={() => {
                  setEditingSegId(null);
                  setScript("roman");
                }}
                className={`cf-seg-item ${script === "roman" ? "active" : ""}`}
              >
                Roman
              </button>
            </div>

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                onClick={() => setExportOpen((o) => !o)}
                className="cf-btn cf-btn-primary cf-btn-sm"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Export</span>
                <ChevronDownIcon className="h-3.5 w-3.5" />
              </button>
              {exportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-1.5 w-44 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-surface-elevated)] py-1.5 shadow-xl"
                >
                  {(["txt", "srt", "json", "md"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportOpen(false);
                        void downloadExport(recording.id, fmt, script);
                      }}
                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                    >
                      {fmt.toUpperCase()} ({script})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] px-4 py-2.5 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Speakers
            </span>
            {speakers.map((spk, idx) => (
              <div key={spk.id} className="flex items-center gap-1">
                {editingSpeakerId === spk.id ? (
                  <input
                    type="text"
                    autoFocus
                    aria-label={`Rename ${spk.name}`}
                    value={speakerDraftName}
                    onChange={(e) => setSpeakerDraftName(e.target.value)}
                    onBlur={() => void handleRenameSpeaker(spk)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleRenameSpeaker(spk);
                      if (e.key === "Escape") setEditingSpeakerId(null);
                    }}
                    className="cf-input h-7 w-32 px-2.5 text-xs"
                  />
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-semibold ${speakerBadgeClass(idx)}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSpeakerId(spk.id);
                        setSpeakerDraftName(spk.name);
                      }}
                      title="Click to rename speaker"
                      className="hover:underline"
                    >
                      {spk.name}
                    </button>
                    {speakers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstOther = speakers.find((o) => o.id !== spk.id);
                          setMergeSource(spk);
                          setMergeTargetId(firstOther?.id || "");
                        }}
                        aria-label={`Merge ${spk.name} into another speaker`}
                        title="Merge into..."
                        className="ml-0.5 inline-flex items-center rounded-full p-0.5 opacity-80 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                      >
                        <MergeIcon className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                )}
              </div>
            ))}

            {speakers.length > 0 && (
              <button
                type="button"
                onClick={() => setRenameAllOpen(true)}
                className="cf-btn cf-btn-ghost h-7 px-3 text-xs"
              >
                <UsersIcon className="h-3.5 w-3.5" />
                <span>Rename Speakers</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <label htmlFor="transcript-search" className="sr-only">
                Search transcript lines
              </label>
              <input
                id="transcript-search"
                type="search"
                value={lineQuery}
                onChange={(e) => setLineQuery(e.target.value)}
                placeholder="Find in transcript..."
                className="cf-input h-8 w-44 pl-8 text-xs"
              />
            </div>

            {speakers.length > 1 && (
              <>
                <label htmlFor="speaker-filter" className="sr-only">
                  Filter by speaker
                </label>
                <select
                  id="speaker-filter"
                  value={filterSpeakerId}
                  onChange={(e) => setFilterSpeakerId(e.target.value)}
                  className="cf-select h-8 text-xs"
                >
                  <option value="all">All speakers</option>
                  {speakers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-3 px-4 py-6 sm:px-6">
        {script === "roman" && (
          <div role="status" className="cf-alert cf-alert-amber">
            Roman script is read-only. Switch back to <strong>Mixed</strong> to edit text.
          </div>
        )}

        {recording.job?.warning && (
          <div role="status" className="cf-alert cf-alert-amber">
            {recording.job.warning}
          </div>
        )}

        {loadError && (
          <div role="alert" className="cf-alert cf-alert-error">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="cf-card py-12 text-center text-sm text-[var(--text-muted)]">
            Loading transcript...
          </div>
        ) : segments.length === 0 ? (
          <div className="cf-card py-12 text-center text-sm text-[var(--text-muted)]">
            No speech detected in this recording.
          </div>
        ) : visibleSegments.length === 0 ? (
          <div className="cf-card py-8 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No lines match your search or speaker filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setLineQuery("");
                setFilterSpeakerId("all");
              }}
              className="cf-btn cf-btn-ghost cf-btn-sm mt-3"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="cf-table-card divide-y divide-[var(--border-default)]">
            {visibleSegments.map((seg, idx) => {
              const spkEntry = speakerIndexMap.get(seg.speaker_id);
              const spkName = spkEntry?.speaker.name || "Speaker";
              const spkIdx = spkEntry?.index ?? 0;
              const isActive = activeSegmentId === seg.id;
              const isSelected = selectedIndex === idx;
              const saveState = saveStateById[seg.id] || "idle";
              const displayText = script === "roman" ? seg.text_roman : seg.text;

              return (
                <div
                  key={seg.id}
                  ref={(el) => {
                    lineRefs.current[seg.id] = el;
                  }}
                  onClick={() => setSelectedIndex(idx)}
                  className={`flex flex-col gap-2 px-5 py-4 transition-colors sm:flex-row sm:items-start sm:gap-4 ${
                    isActive
                      ? "bg-[var(--tint-coral)]"
                      : isSelected
                        ? "bg-[var(--bg-surface-hover)]"
                        : ""
                  }`}
                >
                  <div className="flex shrink-0 items-center gap-2 sm:w-52">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUserScrolledAway(false);
                        playerRef.current?.playFromMs(seg.start_ms);
                      }}
                      aria-label={`Play from ${formatDuration(seg.start_ms)}`}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--accent-coral)] hover:opacity-85"
                    >
                      <PlayIcon className="h-3 w-3" />
                      <span>{formatDuration(seg.start_ms)}</span>
                    </button>

                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          setSpeakerMenuSegId((cur) => (cur === seg.id ? null : seg.id))
                        }
                        className={`min-h-[26px] rounded-full border px-2.5 py-0.5 text-xs font-semibold ${speakerBadgeClass(spkIdx)}`}
                      >
                        {spkName}
                      </button>

                      {speakerMenuSegId === seg.id && (
                        <div className="absolute left-0 z-30 mt-1.5 w-48 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-surface-elevated)] p-2 shadow-xl">
                          <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Move line to
                          </p>
                          {speakers.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                void handleMoveSegmentSpeaker(seg, { speakerId: opt.id })
                              }
                              className="block w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                            >
                              {opt.name}
                            </button>
                          ))}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (newSpeakerName.trim()) {
                                void handleMoveSegmentSpeaker(seg, {
                                  newSpeaker: newSpeakerName.trim(),
                                });
                              }
                            }}
                            className="mt-1.5 flex gap-1.5 border-t border-[var(--border-default)] pt-2"
                          >
                            <input
                              type="text"
                              value={newSpeakerName}
                              onChange={(e) => setNewSpeakerName(e.target.value)}
                              placeholder="New speaker"
                              aria-label="New speaker name"
                              className="cf-input h-8 min-w-0 flex-1 px-2.5 text-xs"
                            />
                            <button type="submit" className="cf-btn cf-btn-primary h-8 px-3 text-xs">
                              Add
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 max-w-prose flex-1">
                    {editingSegId === seg.id ? (
                      <textarea
                        autoFocus
                        rows={2}
                        aria-label="Edit transcript line"
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        onBlur={() => void commitLineEdit(seg, draftText)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            void commitLineEdit(seg, draftText);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setEditingSegId(null);
                            setSaveStateById((prev) => ({ ...prev, [seg.id]: "idle" }));
                          }
                        }}
                        className="cf-textarea devanagari-text"
                      />
                    ) : (
                      <p
                        onClick={() => {
                          if (script === "mixed") {
                            setEditingSegId(seg.id);
                            setDraftText(seg.text);
                          }
                        }}
                        className={`devanagari-text text-[15px] text-[var(--text-primary)] ${
                          script === "mixed"
                            ? "cursor-text rounded-xl px-2 py-0.5 hover:bg-[var(--bg-surface-hover)]"
                            : ""
                        }`}
                      >
                        {displayText}
                      </p>
                    )}

                    <div aria-live="polite" className="mt-1 flex items-center gap-3 text-xs">
                      {saveState === "saving" && (
                        <span className="text-[var(--text-muted)]">Saving...</span>
                      )}
                      {saveState === "failed" && (
                        <button
                          type="button"
                          onClick={() => void commitLineEdit(seg, draftText)}
                          className="font-semibold text-[var(--accent-danger)] underline"
                        >
                          Not saved. Retry
                        </button>
                      )}
                      {saveState === "conflict" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSegId(null);
                            setSaveStateById((prev) => ({ ...prev, [seg.id]: "idle" }));
                            void loadTranscript();
                          }}
                          className="font-semibold text-[var(--accent-amber)] underline"
                        >
                          This line changed. Reload it
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="pt-2 text-center text-xs text-[var(--text-muted)]">
          Shortcuts: <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">Space</kbd>{" "}
          play/pause ·{" "}
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">←</kbd>/
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">→</kbd> seek 5s ·{" "}
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">↑</kbd>/
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">↓</kbd> select line ·{" "}
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5">Enter</kbd> edit
        </p>
      </main>

      {isPlaying && userScrolledAway && activeSegmentId && (
        <button
          type="button"
          onClick={() => {
            setUserScrolledAway(false);
            lineRefs.current[activeSegmentId]?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
          }}
          className="cf-btn cf-btn-primary cf-btn-sm fixed bottom-20 right-6 z-30 shadow-lg"
        >
          Jump to current
        </button>
      )}

      {mergeSource && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="merge-dialog-title"
          className="cf-modal-backdrop"
        >
          <div className="cf-modal max-w-sm">
            <h2 id="merge-dialog-title" className="text-base font-semibold text-[var(--text-primary)]">
              Merge &ldquo;{mergeSource.name}&rdquo;
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              All lines spoken by {mergeSource.name} will move to the target speaker.
            </p>
            <label htmlFor="merge-target" className="cf-label mt-4">
              Merge into
            </label>
            <select
              id="merge-target"
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="cf-select w-full"
            >
              {speakers
                .filter((s) => s.id !== mergeSource.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeSource(null)}
                className="cf-btn cf-btn-ghost cf-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMerge}
                className="cf-btn cf-btn-primary cf-btn-sm"
              >
                Merge speakers
              </button>
            </div>
          </div>
        </div>
      )}

      <RenameSpeakersDialog
        open={renameAllOpen}
        recordingId={recording.id}
        speakers={speakers}
        segments={segments}
        onClose={() => setRenameAllOpen(false)}
        onSaved={(updated) => setSpeakers(updated)}
      />

      <WaveformPlayer
        ref={playerRef}
        audioUrl={audioUrl}
        durationMs={recording.duration_ms}
        onTimeUpdate={setCurrentMs}
        onPlayingChange={setIsPlaying}
      />
    </div>
  );
}

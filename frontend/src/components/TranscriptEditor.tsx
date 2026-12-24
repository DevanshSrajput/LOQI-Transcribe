import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiClientError,
  getAudioUrl,
  getExportUrl,
  getTranscript,
  mergeSpeaker,
  patchSegment,
  patchSpeaker,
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
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ArrowLeftIcon />
              <span>Library</span>
            </button>
            <div>
              <h1 className="text-base font-semibold sm:text-lg">{recording.title}</h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {formatDuration(recording.duration_ms)} · {segments.length} lines · {speakers.length}{" "}
                {speakers.length === 1 ? "speaker" : "speakers"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Script mode"
              className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                aria-pressed={script === "mixed"}
                onClick={() => setScript("mixed")}
                className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold ${
                  script === "mixed"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100"
                    : "text-slate-700 dark:text-slate-300"
                }`}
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
                className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold ${
                  script === "roman"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100"
                    : "text-slate-700 dark:text-slate-300"
                }`}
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
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <DownloadIcon />
                <span>Export</span>
                <ChevronDownIcon className="h-3.5 w-3.5" />
              </button>
              {exportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                >
                  {(["txt", "srt", "json", "md"] as const).map((fmt) => (
                    <a
                      key={fmt}
                      role="menuitem"
                      href={getExportUrl(recording.id, fmt, script)}
                      download
                      onClick={() => setExportOpen(false)}
                      className="block px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      {fmt.toUpperCase()} ({script})
                    </a>
                  ))}
                </div>
              )}
            </div>

            <ThemeToggle />
          </div>
        </div>

        {/* Speakers + Search Sub-Bar */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-2 text-xs dark:border-slate-800 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">Speakers:</span>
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
                    className="rounded border border-blue-500 bg-white px-2 py-0.5 text-xs dark:bg-slate-950"
                  />
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${speakerBadgeClass(idx)}`}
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
                        className="ml-0.5 inline-flex items-center rounded p-0.5 opacity-80 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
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
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <UsersIcon className="h-3.5 w-3.5" />
                <span>Rename Speakers</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <label htmlFor="transcript-search" className="sr-only">
                Search transcript lines
              </label>
              <input
                id="transcript-search"
                type="search"
                value={lineQuery}
                onChange={(e) => setLineQuery(e.target.value)}
                placeholder="Find in transcript..."
                className="min-h-[30px] w-44 rounded-md border border-slate-300 bg-white pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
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
                  className="min-h-[30px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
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

      <main className="mx-auto max-w-4xl space-y-3 px-4 py-5 sm:px-6">
        {script === "roman" && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            Roman script is read-only. Switch back to <strong>Mixed</strong> to edit text.
          </div>
        )}

        {recording.job?.warning && (
          <div
            role="status"
            className="rounded-lg border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
          >
            {recording.job.warning}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
          >
            {loadError}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">
            Loading transcript...
          </p>
        ) : segments.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">
            No speech detected in this recording.
          </p>
        ) : visibleSegments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              No lines match your search or speaker filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setLineQuery("");
                setFilterSpeakerId("all");
              }}
              className="mt-3 rounded-md border border-slate-300 px-3 py-1 text-xs font-medium dark:border-slate-700"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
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
                  className={`flex flex-col gap-2 px-4 py-3.5 transition-colors sm:flex-row sm:items-start sm:gap-4 ${
                    isActive
                      ? "bg-blue-50/90 ring-1 ring-inset ring-blue-300 dark:bg-blue-950/60 dark:ring-blue-700"
                      : isSelected
                        ? "bg-slate-50/80 dark:bg-slate-800/40"
                        : ""
                  }`}
                >
                  <div className="flex shrink-0 items-center gap-2 sm:w-48">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUserScrolledAway(false);
                        playerRef.current?.playFromMs(seg.start_ms);
                      }}
                      aria-label={`Play from ${formatDuration(seg.start_ms)}`}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-blue-700 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-900/50"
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
                        className={`min-h-[26px] rounded-full border px-2.5 py-0.5 text-xs font-medium ${speakerBadgeClass(spkIdx)}`}
                      >
                        {spkName}
                      </button>

                      {speakerMenuSegId === seg.id && (
                        <div className="absolute left-0 z-30 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                          <p className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-500">
                            Move line to
                          </p>
                          {speakers.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                void handleMoveSegmentSpeaker(seg, { speakerId: opt.id })
                              }
                              className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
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
                            className="mt-1 flex gap-1 border-t border-slate-200 pt-1.5 dark:border-slate-800"
                          >
                            <input
                              type="text"
                              value={newSpeakerName}
                              onChange={(e) => setNewSpeakerName(e.target.value)}
                              placeholder="New speaker"
                              aria-label="New speaker name"
                              className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                            />
                            <button
                              type="submit"
                              className="rounded bg-blue-700 px-2 py-1 text-xs font-medium text-white"
                            >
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
                        className="devanagari-text w-full rounded-lg border border-blue-500 bg-white p-2 text-sm dark:bg-slate-950"
                      />
                    ) : (
                      <p
                        onClick={() => {
                          if (script === "mixed") {
                            setEditingSegId(seg.id);
                            setDraftText(seg.text);
                          }
                        }}
                        className={`devanagari-text text-[15px] text-slate-900 dark:text-slate-100 ${
                          script === "mixed"
                            ? "cursor-text rounded-md px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                            : ""
                        }`}
                      >
                        {displayText}
                      </p>
                    )}

                    <div aria-live="polite" className="mt-1 flex items-center gap-3 text-xs">
                      {saveState === "saving" && (
                        <span className="text-slate-500">Saving...</span>
                      )}
                      {saveState === "failed" && (
                        <button
                          type="button"
                          onClick={() => void commitLineEdit(seg, draftText)}
                          className="font-medium text-red-700 underline dark:text-red-400"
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
                          className="font-medium text-amber-800 underline dark:text-amber-300"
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

        <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
          Shortcuts: <kbd className="rounded border px-1">Space</kbd> play/pause ·{" "}
          <kbd className="rounded border px-1">←</kbd>/<kbd className="rounded border px-1">→</kbd>{" "}
          seek 5s · <kbd className="rounded border px-1">↑</kbd>/<kbd className="rounded border px-1">↓</kbd>{" "}
          select line · <kbd className="rounded border px-1">Enter</kbd> edit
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
          className="fixed bottom-20 right-6 z-30 rounded-full bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-blue-800 dark:bg-blue-600"
        >
          Jump to current
        </button>
      )}

      {mergeSource && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="merge-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-300 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h2 id="merge-dialog-title" className="text-base font-semibold">
              Merge &ldquo;{mergeSource.name}&rdquo;
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              All lines spoken by {mergeSource.name} will move to the target speaker.
            </p>
            <label htmlFor="merge-target" className="mt-4 block text-xs font-medium">
              Merge into
            </label>
            <select
              id="merge-target"
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {speakers
                .filter((s) => s.id !== mergeSource.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeSource(null)}
                className="min-h-[34px] rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMerge}
                className="min-h-[34px] rounded-lg bg-blue-700 px-3 py-1 text-xs font-medium text-white"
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
        audioUrl={getAudioUrl(recording.id)}
        durationMs={recording.duration_ms}
        onTimeUpdate={setCurrentMs}
        onPlayingChange={setIsPlaying}
      />
    </div>
  );
}

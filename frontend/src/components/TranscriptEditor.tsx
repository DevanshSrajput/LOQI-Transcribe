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


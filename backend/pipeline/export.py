"""Pure domain exporters for TXT, SRT, JSON, and Markdown formats."""

from __future__ import annotations

import json
from dataclasses import asdict

from backend.pipeline.models import ExportFormat, ScriptMode, Segment, SpeakerInfo

SRT_MAX_CHARS = 84
SRT_MAX_DURATION_MS = 7000


def format_hms(ms: int) -> str:
    """Format integer milliseconds as HH:MM:SS."""
    total_s = max(0, ms // 1000)
    hours, rem = divmod(total_s, 3600)
    minutes, seconds = divmod(rem, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}"


def format_srt_ts(ms: int) -> str:
    """Format integer milliseconds as HH:MM:SS,mmm."""
    clamped = max(0, ms)
    total_s, millis = divmod(clamped, 1000)
    hours, rem = divmod(total_s, 3600)
    minutes, seconds = divmod(rem, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def _pick_text(seg: Segment, script: ScriptMode) -> str:
    return seg.text_roman if script == "roman" else seg.text


def _split_long_segment_for_srt(seg: Segment, text: str) -> list[tuple[int, int, str]]:
    """Split long segments into readable SRT cues using word timings or proportional lengths."""
    duration = max(1, seg.end_ms - seg.start_ms)
    if len(text) <= SRT_MAX_CHARS and duration <= SRT_MAX_DURATION_MS:
        return [(seg.start_ms, seg.end_ms, text)]

    # Use stored word timestamps only if segment text has not been edited (mixed)
    if seg.words and seg.text == seg.original_text and text == seg.text:
        cues: list[tuple[int, int, str]] = []
        buf: list[str] = []
        cue_start = seg.words[0].start_ms
        cue_end = seg.words[0].end_ms
        for w in seg.words:
            candidate = ("".join(buf) + w.word).strip()
            if buf and (
                len(candidate) > SRT_MAX_CHARS or (w.end_ms - cue_start) > SRT_MAX_DURATION_MS
            ):
                cues.append((cue_start, max(cue_start, cue_end), "".join(buf).strip()))
                buf = [w.word]
                cue_start = w.start_ms
                cue_end = w.end_ms
            else:
                buf.append(w.word)
                cue_end = max(cue_end, w.end_ms)
        if buf:
            cues.append((cue_start, max(cue_start, cue_end), "".join(buf).strip()))
        return [c for c in cues if c[2]]

    # Proportional time split by character length for edited or wordless lines
    tokens = text.split()
    if not tokens:
        return [(seg.start_ms, seg.end_ms, text)]

    chunks: list[str] = []
    cur_tokens: list[str] = []
    for tok in tokens:
        joined = " ".join([*cur_tokens, tok])
        if cur_tokens and len(joined) > SRT_MAX_CHARS:
            chunks.append(" ".join(cur_tokens))
            cur_tokens = [tok]
        else:
            cur_tokens.append(tok)
    if cur_tokens:
        chunks.append(" ".join(cur_tokens))

    total_chars = sum(len(c) for c in chunks) or 1
    cues = []
    cursor_ms = seg.start_ms
    for idx, chunk in enumerate(chunks):
        if idx == len(chunks) - 1:
            end_ms = seg.end_ms
        else:
            span = round(duration * (len(chunk) / total_chars))
            end_ms = min(seg.end_ms, max(cursor_ms + 1, cursor_ms + span))
        cues.append((cursor_ms, max(cursor_ms, end_ms), chunk))
        cursor_ms = end_ms
    return cues


def export_txt(segments: list[Segment], script: ScriptMode = "mixed") -> str:
    """Serialize transcript lines to plain TXT."""
    lines = [
        f"[{format_hms(seg.start_ms)}] {seg.speaker_name}: {_pick_text(seg, script)}"
        for seg in segments
    ]
    return ("\n".join(lines) + "\n") if lines else ""


def export_srt(segments: list[Segment], script: ScriptMode = "mixed") -> str:
    """Serialize transcript lines to SubRip (.srt) cues."""
    blocks: list[str] = []
    cue_num = 1
    for seg in segments:
        text = _pick_text(seg, script)
        for start_ms, end_ms, cue_text in _split_long_segment_for_srt(seg, text):
            blocks.append(
                f"{cue_num}\n"
                f"{format_srt_ts(start_ms)} --> {format_srt_ts(end_ms)}\n"
                f"{seg.speaker_name}: {cue_text}"
            )
            cue_num += 1
    return ("\n\n".join(blocks) + "\n") if blocks else ""


def export_json(
    recording_meta: dict,
    speakers: list[SpeakerInfo],
    segments: list[Segment],
    script: ScriptMode = "mixed",
) -> str:
    """Serialize recording, speakers, segments, and original words to JSON."""
    payload = {
        "recording": recording_meta,
        "script": script,
        "speakers": [asdict(s) for s in speakers],
        "segments": [
            {
                "id": seg.id,
                "speaker_id": seg.speaker_id,
                "speaker_name": seg.speaker_name,
                "start_ms": seg.start_ms,
                "end_ms": seg.end_ms,
                "text": _pick_text(seg, script),
                "text_mixed": seg.text,
                "text_roman": seg.text_roman,
                "original_text": seg.original_text,
                "revision": seg.revision,
                "original_words": [asdict(w) for w in seg.words],
            }
            for seg in segments
        ],
    }
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def export_markdown(
    title: str,
    created_at: str,
    duration_ms: int | None,
    segments: list[Segment],
    script: ScriptMode = "mixed",
) -> str:
    """Serialize transcript to Markdown grouped by speaker turns."""
    dur_str = format_hms(duration_ms) if duration_ms is not None else "00:00:00"
    parts = [f"# {title}", "", f"- **Date:** {created_at}", f"- **Length:** {dur_str}", ""]

    prev_speaker: str | None = None
    for seg in segments:
        text = _pick_text(seg, script)
        ts = format_hms(seg.start_ms)
        if seg.speaker_name != prev_speaker:
            parts.append(f"## {seg.speaker_name} ({ts})")
            parts.append("")
            prev_speaker = seg.speaker_name
            parts.append(text)
        else:
            parts.append(f"[{ts}] {text}")
        parts.append("")

    return "\n".join(parts)


def render_export(
    fmt: ExportFormat,
    *,
    title: str,
    created_at: str,
    duration_ms: int | None,
    recording_meta: dict,
    speakers: list[SpeakerInfo],
    segments: list[Segment],
    script: ScriptMode = "mixed",
) -> tuple[str, str, str]:
    """Return (content, media_type, file_extension) for the requested format."""
    if fmt == "txt":
        return export_txt(segments, script), "text/plain; charset=utf-8", "txt"
    if fmt == "srt":
        return export_srt(segments, script), "application/x-subrip; charset=utf-8", "srt"
    if fmt == "json":
        return (
            export_json(recording_meta, speakers, segments, script),
            "application/json; charset=utf-8",
            "json",
        )
    if fmt == "md":
        return (
            export_markdown(title, created_at, duration_ms, segments, script),
            "text/markdown; charset=utf-8",
            "md",
        )
    raise ValueError(f"Unsupported export format: {fmt}")

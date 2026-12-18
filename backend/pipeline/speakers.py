"""Pure helpers for customizing speaker names on generated or saved transcripts."""

from __future__ import annotations

import json
import re
from pathlib import Path

from backend.pipeline.export import render_export
from backend.pipeline.models import ExportFormat, ScriptMode, Segment, SpeakerInfo, Word
from backend.pipeline.romanize import romanize_text

_TXT_LINE_RE = re.compile(r"^\[(\d{2}:\d{2}:\d{2})\]\s+([^:]+):\s*(.*)$")


def parse_speaker_names(raw: str | None) -> list[str]:
    """Parse comma-separated positional speaker names."""
    if not raw:
        return []
    return [part.strip() for part in raw.split(",") if part.strip()]


def parse_speaker_map(raw: str | None) -> dict[str, str]:
    """Parse explicit mappings like '1=SalesPerson,2=Customer' or 'Speaker 1=Ravi'."""
    if not raw:
        return {}
    mapping: dict[str, str] = {}
    for entry in raw.split(","):
        item = entry.strip()
        if "=" not in item:
            continue
        key, val = item.split("=", 1)
        clean_key = key.strip()
        clean_val = val.strip()
        if not clean_key or not clean_val:
            continue
        if clean_key.isdigit():
            mapping[f"Speaker {int(clean_key)}"] = clean_val
        else:
            mapping[clean_key] = clean_val
    return mapping


def apply_speaker_names(
    speakers: list[SpeakerInfo],
    segments: list[Segment],
    *,
    positional_names: list[str] | None = None,
    name_map: dict[str, str] | None = None,
) -> tuple[list[SpeakerInfo], list[Segment]]:
    """Apply positional and explicit speaker renames, preserving extra speakers."""
    pos = positional_names or []
    explicit = name_map or {}
    if not pos and not explicit:
        return speakers, segments

    renamed_by_key: dict[str, str] = {}
    updated_speakers: list[SpeakerInfo] = []
    for idx, spk in enumerate(speakers):
        next_name = spk.name
        if idx < len(pos) and pos[idx].strip():
            next_name = pos[idx].strip()

        for candidate in (f"Speaker {idx + 1}", str(idx + 1), spk.name, spk.label):
            if candidate in explicit:
                next_name = explicit[candidate]
                break

        renamed_by_key[spk.label] = next_name
        renamed_by_key[spk.name] = next_name
        if spk.id:
            renamed_by_key[spk.id] = next_name

        updated_speakers.append(
            SpeakerInfo(id=spk.id, label=spk.label, name=next_name)
        )

    for seg in segments:
        if seg.speaker_label in renamed_by_key:
            seg.speaker_name = renamed_by_key[seg.speaker_label]
        elif seg.speaker_name in renamed_by_key:
            seg.speaker_name = renamed_by_key[seg.speaker_name]
        elif seg.speaker_id in renamed_by_key:
            seg.speaker_name = renamed_by_key[seg.speaker_id]

    return updated_speakers, segments


def _hms_to_ms(hms: str) -> int:
    hh, mm, ss = (int(p) for p in hms.split(":"))
    return (hh * 3600 + mm * 60 + ss) * 1000


def _load_saved_transcript(input_path: Path) -> tuple[dict, list[SpeakerInfo], list[Segment]]:
    """Load transcript data from either saved JSON (CLI/Phase0/export) or TXT format."""
    if input_path.suffix.lower() == ".json":
        data = json.loads(input_path.read_text(encoding="utf-8"))
        raw_segs = data.get("segments", [])
        raw_speakers = data.get("speakers", [])

        speakers: list[SpeakerInfo] = []
        spk_by_id: dict[str, SpeakerInfo] = {}
        for idx, s in enumerate(raw_speakers):
            sid = str(s.get("id") or f"s_{idx + 1}")
            label = str(s.get("label") or f"SPEAKER_{idx:02d}")
            name = str(s.get("name") or f"Speaker {idx + 1}")
            info = SpeakerInfo(id=sid, label=label, name=name)
            speakers.append(info)
            spk_by_id[sid] = info

        seen_names: dict[str, SpeakerInfo] = {s.name: s for s in speakers}
        segments: list[Segment] = []
        for seg in raw_segs:
            sid = str(seg.get("speaker_id") or "")
            spk_info = spk_by_id.get(sid)
            spk_name = str(seg.get("speaker_name") or (spk_info.name if spk_info else ""))
            if not spk_name:
                spk_name = str(seg.get("speaker") or "Speaker 1")
            if spk_name not in seen_names:
                idx = len(speakers)
                new_info = SpeakerInfo(
                    id=sid or f"s_{idx + 1}",
                    label=str(seg.get("speaker_label") or f"SPEAKER_{idx:02d}"),
                    name=spk_name,
                )
                speakers.append(new_info)
                seen_names[spk_name] = new_info
            info_ref = spk_info or seen_names[spk_name]

            text = str(seg.get("text_mixed") or seg.get("text") or "")
            text_roman = str(seg.get("text_roman") or romanize_text(text))
            original_text = str(seg.get("original_text") or text)
            words = [
                Word(
                    start_ms=int(w["start_ms"]),
                    end_ms=int(w["end_ms"]),
                    word=str(w["word"]),
                    confidence=w.get("confidence"),
                )
                for w in seg.get("original_words", [])
            ]
            segments.append(
                Segment(
                    id=str(seg.get("id") or ""),
                    speaker_id=info_ref.id,
                    speaker_label=info_ref.label,
                    speaker_name=info_ref.name,
                    start_ms=int(seg.get("start_ms", 0)),
                    end_ms=int(seg.get("end_ms", seg.get("start_ms", 0))),
                    text=text,
                    text_roman=text_roman,
                    original_text=original_text,
                    revision=int(seg.get("revision", 0)),
                    words=words,
                )
            )
        meta = data.get("recording") or {
            "title": data.get("file") or input_path.stem,
            "duration_ms": int(round(float(data.get("duration_s", 0)) * 1000))
            if "duration_s" in data
            else None,
        }
        return meta, speakers, segments

    # Plain TXT: [HH:MM:SS] Speaker Name: text
    speakers = []
    seen_txt: dict[str, SpeakerInfo] = {}
    segments = []
    for raw_line in input_path.read_text(encoding="utf-8").splitlines():
        m = _TXT_LINE_RE.match(raw_line.strip())
        if not m:
            continue
        hms, spk_name, text = m.groups()
        spk_name = spk_name.strip()
        if spk_name not in seen_txt:
            idx = len(speakers)
            info = SpeakerInfo(
                id=f"s_{idx + 1}",
                label=f"SPEAKER_{idx:02d}",
                name=spk_name,
            )
            speakers.append(info)
            seen_txt[spk_name] = info
        info = seen_txt[spk_name]
        start_ms = _hms_to_ms(hms)
        segments.append(
            Segment(
                speaker_id=info.id,
                speaker_label=info.label,
                speaker_name=info.name,
                start_ms=start_ms,
                end_ms=start_ms,
                text=text,
                text_roman=romanize_text(text),
                original_text=text,
            )
        )
    return {"title": input_path.stem, "duration_ms": None}, speakers, segments


def rename_saved_transcript(
    input_path: Path,
    out_path: Path | None = None,
    *,
    positional_names: list[str] | None = None,
    name_map: dict[str, str] | None = None,
    fmt: ExportFormat | None = None,
    script: ScriptMode = "mixed",
) -> Path:
    """Rename speakers in an existing saved JSON/TXT transcript and write output."""
    meta, speakers, segments = _load_saved_transcript(input_path)
    updated_speakers, updated_segments = apply_speaker_names(
        speakers,
        segments,
        positional_names=positional_names,
        name_map=name_map,
    )

    target = out_path or input_path
    resolved_fmt: ExportFormat = fmt or (
        target.suffix.lower().lstrip(".")
        if target.suffix.lower().lstrip(".") in ("txt", "srt", "json", "md")
        else "txt"
    )  # type: ignore[assignment]

    content, _, _ = render_export(
        resolved_fmt,
        title=str(meta.get("title") or input_path.stem),
        created_at=str(meta.get("created_at") or ""),
        duration_ms=meta.get("duration_ms"),
        recording_meta=meta,
        speakers=updated_speakers,
        segments=updated_segments,
        script=script,
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return target

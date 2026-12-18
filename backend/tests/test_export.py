"""Unit tests for TXT, SRT, JSON, and Markdown transcript exporters."""

import json

from backend.pipeline.export import export_json, export_markdown, export_srt, export_txt
from backend.pipeline.models import Segment, SpeakerInfo, Word


def _sample_segments() -> list[Segment]:
    return [
        Segment(
            id="g_1",
            speaker_id="s_1",
            speaker_label="SPEAKER_00",
            speaker_name="Ravi",
            start_ms=0,
            end_ms=3800,
            text="हाँ तो last week का update दे दो",
            text_roman="haan to last week ka update de do",
            original_text="हाँ तो last week का update दे दो",
            revision=0,
            words=[
                Word(0, 500, "हाँ"),
                Word(500, 900, " तो"),
                Word(900, 1500, " last"),
                Word(1500, 2000, " week"),
                Word(2000, 2400, " का"),
                Word(2400, 3000, " update"),
                Word(3000, 3400, " दे"),
                Word(3400, 3800, " दो"),
            ],
        )
    ]


def test_export_txt_both_scripts() -> None:
    segs = _sample_segments()
    assert export_txt(segs, "mixed") == "[00:00:00] Ravi: हाँ तो last week का update दे दो\n"
    assert export_txt(segs, "roman") == "[00:00:00] Ravi: haan to last week ka update de do\n"


def test_export_srt_splits_unedited_by_word_times_and_edited_proportionally() -> None:
    long_words = [
        Word(i * 1000, (i + 1) * 1000, f" word{i:02d}longtoken") for i in range(10)
    ]
    unedited = Segment(
        id="g_long",
        speaker_id="s_1",
        speaker_label="SPEAKER_00",
        speaker_name="Speaker 1",
        start_ms=0,
        end_ms=10000,
        text="".join(w.word for w in long_words).strip(),
        text_roman="".join(w.word for w in long_words).strip(),
        original_text="".join(w.word for w in long_words).strip(),
        words=long_words,
    )
    srt_unedited = export_srt([unedited], "mixed")
    assert "00:00:00,000 -->" in srt_unedited
    assert "\n2\n" in srt_unedited

    # Edited text triggers proportional time splitting
    edited = Segment(
        id="g_edit",
        speaker_id="s_1",
        speaker_label="SPEAKER_00",
        speaker_name="Speaker 1",
        start_ms=0,
        end_ms=10000,
        text=" ".join(["editedtoken"] * 12),
        text_roman=" ".join(["editedtoken"] * 12),
        original_text="short original",
        words=long_words,
    )
    srt_edited = export_srt([edited], "mixed")
    assert "\n2\n" in srt_edited
    assert "--> 00:00:10,000" in srt_edited


def test_export_json_preserves_original_words_and_markdown_formats_headings() -> None:
    segs = _sample_segments()
    speakers = [SpeakerInfo(id="s_1", label="SPEAKER_00", name="Ravi")]
    raw_json = export_json({"id": "r_1"}, speakers, segs, "mixed")
    data = json.loads(raw_json)
    assert data["segments"][0]["original_words"][0]["word"] == "हाँ"
    md = export_markdown("Standup", "2026-12-29T00:00:00Z", 3800, segs, "roman")
    assert "# Standup" in md
    assert "## Ravi (00:00:00)" in md
    assert "haan to last week ka update de do" in md

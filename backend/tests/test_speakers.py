"""Unit tests for custom speaker naming, mapping, and saved-transcript renaming."""

import json
from pathlib import Path

from backend.pipeline.models import Segment, SpeakerInfo
from backend.pipeline.speakers import (
    apply_speaker_names,
    parse_speaker_map,
    parse_speaker_names,
    rename_saved_transcript,
)


def test_parse_speaker_names_and_map() -> None:
    assert parse_speaker_names("SalesPerson, Customer , ") == ["SalesPerson", "Customer"]
    assert parse_speaker_map("1=Customer, 2 = SalesPerson") == {
        "Speaker 1": "Customer",
        "Speaker 2": "SalesPerson",
    }


def test_apply_speaker_names_preserves_extra_speakers() -> None:
    speakers = [
        SpeakerInfo(id="s_1", label="SPEAKER_00", name="Speaker 1"),
        SpeakerInfo(id="s_2", label="SPEAKER_01", name="Speaker 2"),
        SpeakerInfo(id="s_3", label="SPEAKER_02", name="Speaker 3"),
    ]
    segments = [
        Segment("SPEAKER_00", "Speaker 1", 0, 1000, "Hi", "Hi", "Hi", speaker_id="s_1"),
        Segment("SPEAKER_01", "Speaker 2", 1000, 2000, "Hello", "Hello", "Hello", speaker_id="s_2"),
        Segment(
            "SPEAKER_02", "Speaker 3", 2000, 3000, "Joining", "Joining", "Joining", speaker_id="s_3"
        ),
    ]
    updated_spks, updated_segs = apply_speaker_names(
        speakers,
        segments,
        positional_names=["SalesPerson", "Customer"],
    )
    assert [s.name for s in updated_spks] == ["SalesPerson", "Customer", "Speaker 3"]
    assert [s.speaker_name for s in updated_segs] == ["SalesPerson", "Customer", "Speaker 3"]


def test_rename_saved_transcript_for_json_and_txt(tmp_path: Path) -> None:
    phase0_json = tmp_path / "call.json"
    phase0_json.write_text(
        json.dumps(
            {
                "file": "call",
                "duration_s": 10.0,
                "segments": [
                    {"speaker": "Speaker 1", "start_ms": 0, "end_ms": 1000, "text": "Hello"},
                    {"speaker": "Speaker 2", "start_ms": 1000, "end_ms": 3000, "text": "Hi ma'am"},
                ],
            }
        ),
        encoding="utf-8",
    )
    out_txt = tmp_path / "call_renamed.txt"
    rename_saved_transcript(
        phase0_json,
        out_txt,
        name_map={"1": "Customer", "2": "SalesPerson"},
    )
    assert out_txt.read_text(encoding="utf-8") == (
        "[00:00:00] Customer: Hello\n"
        "[00:00:01] SalesPerson: Hi ma'am\n"
    )

    # Also verify renaming an existing .txt transcript directly
    txt_in = tmp_path / "raw.txt"
    txt_in.write_text(
        "[00:00:00] Speaker 1: Namaste\n[00:00:04] Speaker 2: Welcome\n",
        encoding="utf-8",
    )
    rename_saved_transcript(txt_in, positional_names=["SalesPerson", "Customer"])
    assert txt_in.read_text(encoding="utf-8") == (
        "[00:00:00] SalesPerson: Namaste\n"
        "[00:00:04] Customer: Welcome\n"
    )

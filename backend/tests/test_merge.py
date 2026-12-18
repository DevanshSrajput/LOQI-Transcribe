"""Unit tests for word-to-speaker merging and line splitting rules."""

from backend.pipeline.merge import merge_words_and_turns
from backend.pipeline.models import Turn, Word


def test_merge_numbers_speakers_by_first_appearance_and_splits_on_change() -> None:
    words = [
        Word(0, 400, "हाँ"),
        Word(420, 700, " तो"),
        Word(1200, 1600, " deployment"),
        Word(1650, 2000, " done"),
    ]
    turns = [
        Turn(0, 900, "SPEAKER_02"),
        Turn(1000, 2200, "SPEAKER_00"),
    ]

    segments = merge_words_and_turns(words, turns)
    assert len(segments) == 2
    assert segments[0].speaker_label == "SPEAKER_02"
    assert segments[0].speaker_name == "Speaker 1"
    assert segments[0].text == "हाँ तो"
    assert segments[0].text_roman == "haan to"

    assert segments[1].speaker_label == "SPEAKER_00"
    assert segments[1].speaker_name == "Speaker 2"
    assert segments[1].text == "deployment done"


def test_merge_uses_nearest_turn_when_word_has_zero_overlap() -> None:
    words = [Word(950, 1050, " hello")]
    turns = [Turn(0, 500, "SPEAKER_00"), Turn(1100, 2000, "SPEAKER_01")]
    segments = merge_words_and_turns(words, turns)
    assert len(segments) == 1
    assert segments[0].speaker_label == "SPEAKER_01"


def test_merge_splits_on_pause_over_1s_and_punctuation_after_15s_and_30s_cap() -> None:
    words = [
        Word(0, 500, "First"),
        Word(1600, 2000, " second."),  # pause = 1100 ms > 1000 ms -> split
        Word(2100, 17500, " long sentence."),  # >= 15s + punctuation -> split next
        Word(17600, 18000, " Next"),
        Word(18100, 49000, " capped"),  # > 30s from 17600 -> split
    ]
    turns = [Turn(0, 50000, "SPEAKER_00")]
    segments = merge_words_and_turns(words, turns)
    assert [s.text for s in segments] == ["First", "second. long sentence.", "Next", "capped"]


def test_merge_defaults_to_speaker_1_when_no_turns_exist() -> None:
    segments = merge_words_and_turns([Word(0, 500, "Test")], [])
    assert len(segments) == 1
    assert segments[0].speaker_name == "Speaker 1"

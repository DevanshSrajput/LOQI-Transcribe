"""Pure domain logic for merging ASR words with exclusive speaker diarization turns."""

from __future__ import annotations

from backend.pipeline.models import Segment, Turn, Word
from backend.pipeline.romanize import romanize_text

MAX_PAUSE_MS = 1000
SOFT_LINE_LIMIT_MS = 15000
HARD_LINE_LIMIT_MS = 30000
SENTENCE_ENDINGS = (".", "?", "!", "।")


def assign_speaker(word_start_ms: int, word_end_ms: int, turns: list[Turn]) -> str:
    """Assign a word to the speaker turn with maximum overlap, else nearest turn."""
    if not turns:
        return "SPEAKER_00"

    best_speaker: str | None = None
    best_overlap = 0
    for turn in turns:
        overlap = min(word_end_ms, turn.end_ms) - max(word_start_ms, turn.start_ms)
        if overlap > best_overlap:
            best_overlap = overlap
            best_speaker = turn.speaker

    if best_speaker is not None:
        return best_speaker

    word_mid = (word_start_ms + word_end_ms) / 2.0
    nearest = min(
        turns,
        key=lambda t: (
            0.0
            if t.start_ms <= word_mid <= t.end_ms
            else min(abs(word_mid - t.start_ms), abs(word_mid - t.end_ms))
        ),
    )
    return nearest.speaker


def _join_words(words: list[Word]) -> str:
    """Combine Whisper word tokens cleanly into normalized line text."""
    return "".join(w.word for w in words).strip()


def merge_words_and_turns(words: list[Word], turns: list[Turn]) -> list[Segment]:
    """Merge word timestamps and exclusive speaker turns into transcript segments."""
    if not words:
        return []

    speaker_names: dict[str, str] = {}
    segments: list[Segment] = []

    current_speaker_label = ""
    current_words: list[Word] = []
    current_start_ms = 0
    current_end_ms = 0

    def flush() -> None:
        if not current_words:
            return
        text = _join_words(current_words)
        if not text:
            return
        segments.append(
            Segment(
                speaker_label=current_speaker_label,
                speaker_name=speaker_names[current_speaker_label],
                start_ms=current_start_ms,
                end_ms=max(current_start_ms, current_end_ms),
                text=text,
                text_roman=romanize_text(text),
                original_text=text,
                words=list(current_words),
            )
        )

    for w in words:
        label = assign_speaker(w.start_ms, w.end_ms, turns)
        if label not in speaker_names:
            speaker_names[label] = f"Speaker {len(speaker_names) + 1}"

        if not current_words:
            current_speaker_label = label
            current_words = [w]
            current_start_ms = w.start_ms
            current_end_ms = max(w.start_ms, w.end_ms)
            continue

        pause_ms = w.start_ms - current_end_ms
        current_duration_ms = current_end_ms - current_start_ms
        current_text = _join_words(current_words)
        ends_sentence = current_text.endswith(SENTENCE_ENDINGS)
        projected_duration_ms = max(current_end_ms, w.end_ms) - current_start_ms

        should_split = (
            label != current_speaker_label
            or pause_ms > MAX_PAUSE_MS
            or (current_duration_ms >= SOFT_LINE_LIMIT_MS and ends_sentence)
            or projected_duration_ms > HARD_LINE_LIMIT_MS
        )

        if should_split:
            flush()
            current_speaker_label = label
            current_words = [w]
            current_start_ms = w.start_ms
            current_end_ms = max(w.start_ms, w.end_ms)
        else:
            current_words.append(w)
            current_end_ms = max(current_end_ms, w.end_ms)

    flush()
    return segments

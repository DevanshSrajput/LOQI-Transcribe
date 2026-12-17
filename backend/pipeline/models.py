"""Domain data structures and error types for the transcription pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

LanguageMode = Literal["auto", "hi", "en", "hinglish"]
ExportFormat = Literal["txt", "srt", "json", "md"]
ScriptMode = Literal["mixed", "roman"]


class PipelineError(RuntimeError):
    """Structured operational error raised by pipeline stages."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True, slots=True)
class Word:
    start_ms: int
    end_ms: int
    word: str
    confidence: float | None = None


@dataclass(frozen=True, slots=True)
class Turn:
    start_ms: int
    end_ms: int
    speaker: str


@dataclass(frozen=True, slots=True)
class SpeakerInfo:
    id: str
    label: str
    name: str


@dataclass(slots=True)
class Segment:
    speaker_label: str
    speaker_name: str
    start_ms: int
    end_ms: int
    text: str
    text_roman: str
    original_text: str
    words: list[Word] = field(default_factory=list)
    id: str = ""
    speaker_id: str = ""
    revision: int = 0


@dataclass(frozen=True, slots=True)
class PreparedAudio:
    wav_path: Path
    play_path: Path
    duration_ms: int

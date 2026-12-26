"""Phase 1 benchmark harness for comparing ASR setups, WER, DER, timing, and speed."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from backend.pipeline.asr import transcribe_wav
from backend.pipeline.diarize import diarize_wav
from backend.pipeline.merge import merge_words_and_turns
from backend.pipeline.models import Turn, Word
from backend.pipeline.prepare import prepare_audio
from backend.pipeline.romanize import romanize_text
from jiwer import wer
from pyannote.core import Annotation
from pyannote.core import Segment as PyannoteSegment
from pyannote.metrics.diarization import DiarizationErrorRate

CANDIDATE_SETUPS: dict[str, dict] = {
    "large-v3-hi-prompt": {
        "model": "large-v3",
        "language_mode": "hinglish",
        "batch_size": 4,
        "notes": "Whisper large-v3, language='hi', mixed-script initial_prompt",
    },
    "large-v3-multilingual": {
        "model": "large-v3",
        "language_mode": "auto",
        "batch_size": 1,
        "notes": "Whisper large-v3, auto language per segment",
    },
    "large-v3-turbo": {
        "model": "large-v3-turbo",
        "language_mode": "hinglish",
        "batch_size": 4,
        "notes": "Whisper large-v3-turbo faster-whisper",
    },
    "trelis-hinglish-preview": {
        "model": "Trelis/whisper-hinglish-preview",
        "language_mode": "hinglish",
        "batch_size": 1,
        "notes": "Requires CT2 conversion or transformers adapter; pin revision",
    },
    "shunyalabs-zero-stt-hinglish": {
        "model": "shunyalabs/zero-stt-hinglish",
        "language_mode": "hinglish",
        "batch_size": 1,
        "notes": "Check OpenRAIL terms; Whisper-medium Hinglish fine-tune",
    },
}


def load_rttm(rttm_path: Path) -> Annotation:
    """Parse an RTTM file into a pyannote Annotation."""
    ann = Annotation()
    for line in rttm_path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split()
        if len(parts) >= 8 and parts[0] == "SPEAKER":
            start = float(parts[3])
            dur = float(parts[4])
            speaker = parts[7]
            ann[PyannoteSegment(start, start + dur)] = speaker
    return ann


def turns_to_annotation(turns: list[Turn]) -> Annotation:
    """Convert millisecond Turns into a pyannote Annotation."""
    ann = Annotation()
    for t in turns:
        ann[PyannoteSegment(t.start_ms / 1000.0, t.end_ms / 1000.0)] = t.speaker
    return ann


def compute_start_timing_accuracy(
    ref_starts_ms: list[int],
    hyp_starts_ms: list[int],
    tolerance_ms: int = 500,
) -> float:
    """Return fraction of reference line start times matched within tolerance_ms."""
    if not ref_starts_ms:
        return 1.0
    if not hyp_starts_ms:
        return 0.0
    matched = sum(
        1
        for ref_t in ref_starts_ms
        if min(abs(ref_t - hyp_t) for hyp_t in hyp_starts_ms) <= tolerance_ms
    )
    return matched / len(ref_starts_ms)



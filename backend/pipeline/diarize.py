"""Speaker diarization stage powered by pyannote.audio 4 community-1."""

from __future__ import annotations

import argparse
import json
import os
import sys
import wave
from pathlib import Path


def _load_wav_tensor(wav_path: Path):
    """Load 16 kHz mono 16-bit PCM WAV into (1, N) float32 tensor without torchcodec."""
    import numpy as np
    import torch

    with wave.open(str(wav_path), "rb") as wf:
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise ValueError("Expected 16-bit mono WAV for diarization")
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    pcm = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return torch.from_numpy(pcm).unsqueeze(0), sr



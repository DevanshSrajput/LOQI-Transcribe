"""Local runtime health diagnostics (GPU, ffmpeg, cached models, worker heartbeat)."""

from __future__ import annotations

import os
import shutil
import time
from pathlib import Path


def _hf_hub_dir() -> Path:
    custom = os.environ.get("HF_HOME")
    base = Path(custom) if custom else Path.home() / ".cache" / "huggingface"
    return base / "hub"


def check_cached_models(asr_model: str = "large-v3") -> dict[str, bool]:
    """Check locally cached model directories without making network requests."""
    hub = _hf_hub_dir()
    if not hub.is_dir():
        return {"asr": False, "diarize": False}

    dirs = [p.name.lower() for p in hub.iterdir() if p.is_dir()]
    asr_needle = asr_model.replace("/", "--").lower()
    has_asr = any(asr_needle in d and "whisper" in d for d in dirs) or any(
        d.startswith("models--systran--faster-whisper-") and asr_needle in d for d in dirs
    )
    has_diar = any("speaker-diarization-community-1" in d for d in dirs)
    return {"asr": has_asr, "diarize": has_diar}



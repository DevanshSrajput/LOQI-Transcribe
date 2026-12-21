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


def check_gpu_available() -> dict[str, object]:
    """Check CUDA visibility via torch if installed."""
    try:
        import torch

        available = bool(torch.cuda.is_available())
        name = torch.cuda.get_device_name(0) if available else None
        return {"available": available, "device_name": name}
    except Exception:
        return {"available": False, "device_name": None}


def get_health_status(heartbeat_path: Path, asr_model: str = "large-v3") -> dict[str, object]:
    """Build /api/health response matching Backend_Schema.md."""
    ffmpeg_ok = shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None
    models = check_cached_models(asr_model)
    gpu = check_gpu_available()

    heartbeat_age_s: float | None = None
    if heartbeat_path.is_file():
        try:
            raw = heartbeat_path.read_text(encoding="utf-8").strip()
            ts = float(raw) if raw else heartbeat_path.stat().st_mtime
            heartbeat_age_s = round(max(0.0, time.time() - ts), 2)
        except ValueError:
            heartbeat_age_s = round(max(0.0, time.time() - heartbeat_path.stat().st_mtime), 2)

    missing_models: list[str] = []
    if not models["asr"]:
        missing_models.append(f"faster-whisper ({asr_model})")
    if not models["diarize"]:
        missing_models.append("pyannote/speaker-diarization-community-1")

    return {
        "status": "ok" if (ffmpeg_ok and not missing_models) else "setup_required",
        "ffmpeg_present": ffmpeg_ok,
        "gpu": gpu,
        "models_present": models,
        "missing_models": missing_models,
        "worker_heartbeat_age_s": heartbeat_age_s,
    }

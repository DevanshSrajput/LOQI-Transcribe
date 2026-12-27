"""Phase 0 GPU proof & audio transcription runner for RTX 3050 6 GB validation.

Runs ASR (faster-whisper) and diarization (pyannote.audio 4 community-1) in
isolated child processes so CUDA VRAM is completely released between stages.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import wave
from pathlib import Path


def register_nvidia_dll_dirs() -> None:
    """Add pip-installed NVIDIA cuBLAS/cuDNN bin dirs on Windows before CTranslate2 load."""
    if os.name != "nt":
        return
    for pkg in ("nvidia.cublas", "nvidia.cudnn"):
        try:
            mod = __import__(pkg, fromlist=["__path__"])
        except ImportError:
            continue
        paths = getattr(mod, "__path__", None)
        if not paths:
            continue
        bin_dir = Path(list(paths)[0]).resolve() / "bin"
        if bin_dir.is_dir():
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}"


def query_nvidia_smi_vram_mb() -> tuple[int, int] | None:
    """Return (used_mb, total_mb) from nvidia-smi, or None if unavailable."""
    try:
        res = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        first_line = res.stdout.strip().splitlines()[0]
        used_s, total_s = [p.strip() for p in first_line.split(",")[:2]]
        return int(used_s), int(total_s)
    except Exception:
        return None


def prepare_wav(input_path: Path, wav_path: Path) -> float:
    """Convert input audio to 16 kHz mono 16-bit PCM WAV using ffmpeg without shell."""
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    if not wav_path.exists():
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-protocol_whitelist",
                "file,pipe",
                "-i",
                str(input_path),
                "-vn",
                "-acodec",
                "pcm_s16le",
                "-ar",
                "16000",
                "-ac",
                "1",
                str(wav_path),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(wav_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(probe.stdout.strip())


def build_long_wav(source_wavs: list[Path], out_wav: Path, target_seconds: float) -> float:
    """Concatenate/loop prepared 16 kHz WAVs via ffmpeg to hit a target test duration."""
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    concat_list = out_wav.with_suffix(".concat.txt")
    durations = []
    for p in source_wavs:
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(p),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        durations.append((p, float(probe.stdout.strip())))

    lines: list[str] = []
    acc = 0.0
    idx = 0
    while acc < target_seconds:
        p, dur = durations[idx % len(durations)]
        escaped = str(p.resolve()).replace("'", "'\\''")
        lines.append(f"file '{escaped}'")
        acc += dur
        idx += 1

    concat_list.write_text("\n".join(lines) + "\n", encoding="utf-8")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-t",
            f"{target_seconds:.2f}",
            "-c",
            "copy",
            str(out_wav),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    probe_out = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(out_wav),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(probe_out.stdout.strip())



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


def worker_transcribe(
    wav_path: Path,
    out_json: Path,
    model_name: str,
    compute_type: str,
    language: str | None,
    batch_size: int = 1,
) -> None:
    """Child process: run faster-whisper and write word timestamps + VRAM metrics."""
    register_nvidia_dll_dirs()
    import torch
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"
    t0 = time.perf_counter()
    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    model = WhisperModel(model_name, device="cuda", compute_type=compute_type)
    prompt = (
        "हाँ तो basically last week का deployment हो गया है, "
        "please update दे दो और Friday तक close करो."
    )
    if batch_size > 1:
        batched = BatchedInferencePipeline(model=model)
        segments_iter, info = batched.transcribe(
            str(wav_path),
            batch_size=batch_size,
            language=language,
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            initial_prompt=prompt,
        )
    else:
        segments_iter, info = model.transcribe(
            str(wav_path),
            language=language,
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            initial_prompt=prompt,
        )

    words: list[dict] = []
    raw_segments: list[dict] = []
    for seg in segments_iter:
        raw_segments.append(
            {
                "start_ms": int(round(seg.start * 1000)),
                "end_ms": int(round(seg.end * 1000)),
                "text": seg.text.strip(),
            }
        )
        if seg.words:
            for w in seg.words:
                words.append(
                    {
                        "start_ms": int(round(w.start * 1000)),
                        "end_ms": int(round(w.end * 1000)),
                        "word": w.word,
                        "probability": float(w.probability),
                    }
                )

    elapsed = time.perf_counter() - t0
    smi = query_nvidia_smi_vram_mb()
    torch_peak_mb = (
        round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        if torch.cuda.is_available()
        else 0.0
    )

    payload = {
        "model": model_name,
        "compute_type": compute_type,
        "batch_size": batch_size,
        "language": info.language,
        "language_probability": float(info.language_probability),
        "duration_s": float(info.duration),
        "elapsed_s": round(elapsed, 2),
        "torch_peak_vram_mb": torch_peak_mb,
        "nvidia_smi_used_mb": smi[0] if smi else None,
        "nvidia_smi_total_mb": smi[1] if smi else None,
        "words": words,
        "raw_segments": raw_segments,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def load_wav_tensor(wav_path: Path):
    """Load 16 kHz mono PCM WAV into (1, N) float32 torch tensor without torchcodec."""
    import numpy as np
    import torch

    with wave.open(str(wav_path), "rb") as wf:
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise ValueError("Expected 16-bit mono WAV")
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    pcm = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return torch.from_numpy(pcm).unsqueeze(0), sr


def worker_diarize(wav_path: Path, out_json: Path, device: str, embedding_batch_size: int | None) -> None:
    """Child process: run pyannote community-1 and write exclusive speaker turns + VRAM."""
    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"
    import torch
    from pyannote.audio import Pipeline

    t0 = time.perf_counter()
    if device == "cuda" and torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    token = os.environ.get("HF_TOKEN") or True
    pipeline = Pipeline.from_pretrained("pyannote/speaker-diarization-community-1", token=token)
    if embedding_batch_size is not None and hasattr(pipeline, "embedding_batch_size"):
        pipeline.embedding_batch_size = embedding_batch_size
    pipeline.to(torch.device(device))

    waveform, sr = load_wav_tensor(wav_path)
    output = pipeline({"waveform": waveform, "sample_rate": sr})

    annotation = getattr(output, "exclusive_speaker_diarization", None) or getattr(
        output, "speaker_diarization", output
    )
    turns = [
        {
            "start_ms": int(round(turn.start * 1000)),
            "end_ms": int(round(turn.end * 1000)),
            "speaker": str(speaker),
        }
        for turn, _, speaker in annotation.itertracks(yield_label=True)
    ]

    elapsed = time.perf_counter() - t0
    smi = query_nvidia_smi_vram_mb()
    torch_peak_mb = (
        round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        if device == "cuda" and torch.cuda.is_available()
        else 0.0
    )

    payload = {
        "pipeline": "pyannote/speaker-diarization-community-1",
        "device": device,
        "embedding_batch_size": embedding_batch_size,
        "elapsed_s": round(elapsed, 2),
        "torch_peak_vram_mb": torch_peak_mb,
        "nvidia_smi_used_mb": smi[0] if smi else None,
        "nvidia_smi_total_mb": smi[1] if smi else None,
        "turns": turns,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")



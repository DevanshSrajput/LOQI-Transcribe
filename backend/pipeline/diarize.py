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


def diarize_wav(
    wav_path: Path,
    *,
    min_speakers: int | None = None,
    max_speakers: int | None = None,
    device: str | None = None,
    embedding_batch_size: int | None = None,
) -> dict:
    """Run pyannote exclusive speaker diarization and return turn dicts."""
    os.environ.setdefault("PYANNOTE_METRICS_ENABLED", "0")
    import torch
    from pyannote.audio import Pipeline

    target_device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    token = os.environ.get("HF_TOKEN") or True
    pipeline = Pipeline.from_pretrained("pyannote/speaker-diarization-community-1", token=token)
    if embedding_batch_size is not None and hasattr(pipeline, "embedding_batch_size"):
        pipeline.embedding_batch_size = embedding_batch_size
    pipeline.to(torch.device(target_device))

    waveform, sr = _load_wav_tensor(wav_path)
    call_kwargs: dict[str, object] = {}
    if min_speakers is not None:
        call_kwargs["min_speakers"] = min_speakers
    if max_speakers is not None:
        call_kwargs["max_speakers"] = max_speakers

    output = pipeline({"waveform": waveform, "sample_rate": sr}, **call_kwargs)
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
    return {"device": target_device, "turns": turns}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Isolated diarization child-process worker")
    parser.add_argument("--wav", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--min-speakers", type=int, default=None)
    parser.add_argument("--max-speakers", type=int, default=None)
    parser.add_argument("--device", default="cuda")
    parser.add_argument("--embedding-batch-size", type=int, default=None)
    args = parser.parse_args(argv)

    result = diarize_wav(
        Path(args.wav),
        min_speakers=args.min_speakers,
        max_speakers=args.max_speakers,
        device=args.device,
        embedding_batch_size=args.embedding_batch_size,
    )
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

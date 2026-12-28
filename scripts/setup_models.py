"""One-time online setup script to download and verify required ML models locally."""

from __future__ import annotations

import argparse
import os
import sys


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Download and verify local Transcriber models")
    parser.add_argument("--asr-model", default=os.environ.get("ASR_MODEL", "large-v3"))
    args = parser.parse_args(argv)

    os.environ["HF_HUB_OFFLINE"] = "0"
    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"

    from faster_whisper import WhisperModel
    from pyannote.audio import Pipeline

    print(f"[1/2] Downloading faster-whisper ({args.asr_model})...", flush=True)
    WhisperModel(args.asr_model, device="cpu", compute_type="int8")

    print("[2/2] Downloading pyannote/speaker-diarization-community-1...", flush=True)
    token = os.environ.get("HF_TOKEN") or True
    Pipeline.from_pretrained("pyannote/speaker-diarization-community-1", token=token)

    print("All required models cached locally. Runtime can now run with HF_HUB_OFFLINE=1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

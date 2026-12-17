"""Speech-to-text stage powered by faster-whisper with child-process progress."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from backend.pipeline.models import LanguageMode

HINGLISH_PROMPT = (
    "हाँ तो basically last week का deployment हो गया है, "
    "please update दे दो और Friday तक close करो."
)


def register_nvidia_dll_dirs() -> None:
    """Register pip-installed NVIDIA cuBLAS/cuDNN DLL directories on Windows."""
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


def _language_kwargs(language_mode: LanguageMode) -> dict:
    if language_mode == "en":
        return {"language": "en", "initial_prompt": None}
    if language_mode == "hi":
        return {"language": "hi", "initial_prompt": None}
    if language_mode == "hinglish":
        return {"language": "hi", "initial_prompt": HINGLISH_PROMPT}
    return {"language": None, "initial_prompt": HINGLISH_PROMPT}


def transcribe_wav(
    wav_path: Path,
    *,
    language_mode: LanguageMode = "auto",
    model_name: str = "large-v3",
    compute_type: str = "int8_float16",
    batch_size: int = 4,
    emit_progress: bool = False,
) -> dict:
    """Run faster-whisper transcription and return words plus detected metadata."""
    register_nvidia_dll_dirs()
    import torch
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    device = "cuda" if torch.cuda.is_available() else "cpu"
    active_compute = compute_type if device == "cuda" else "int8"
    lang_opts = _language_kwargs(language_mode)

    model = WhisperModel(model_name, device=device, compute_type=active_compute)
    if batch_size > 1:
        runner = BatchedInferencePipeline(model=model)
        segments_iter, info = runner.transcribe(
            str(wav_path),
            batch_size=batch_size,
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            **lang_opts,
        )
    else:
        segments_iter, info = model.transcribe(
            str(wav_path),
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            **lang_opts,
        )

    words: list[dict] = []
    total_duration = float(info.duration or 0.0)
    last_pct = -1
    for seg in segments_iter:
        if seg.words:
            for w in seg.words:
                words.append(
                    {
                        "start_ms": int(round(w.start * 1000)),
                        "end_ms": int(round(w.end * 1000)),
                        "word": w.word,
                        "confidence": float(w.probability),
                    }
                )
        if emit_progress and total_duration > 0:
            pct = min(99, max(0, int((seg.end / total_duration) * 100)))
            if pct > last_pct:
                last_pct = pct
                print(json.dumps({"progress": round(pct / 100.0, 3)}), flush=True)

    return {
        "model": model_name,
        "compute_type": active_compute,
        "language": info.language,
        "duration_ms": int(round(total_duration * 1000)),
        "words": words,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Isolated ASR child-process worker")
    parser.add_argument("--wav", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--language", default="auto", choices=("auto", "hi", "en", "hinglish"))
    parser.add_argument("--model", default="large-v3")
    parser.add_argument("--compute-type", default="int8_float16")
    parser.add_argument("--batch-size", type=int, default=4)
    args = parser.parse_args(argv)

    result = transcribe_wav(
        Path(args.wav),
        language_mode=args.language,
        model_name=args.model,
        compute_type=args.compute_type,
        batch_size=args.batch_size,
        emit_progress=True,
    )
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

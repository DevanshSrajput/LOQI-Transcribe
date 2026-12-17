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



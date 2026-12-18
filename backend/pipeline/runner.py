"""Child-process pipeline orchestrator with cancellation polling and OOM recovery."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from backend.pipeline.merge import merge_words_and_turns
from backend.pipeline.models import (
    LanguageMode,
    PipelineError,
    Segment,
    SpeakerInfo,
    Turn,
    Word,
)
from backend.pipeline.prepare import prepare_audio
from backend.pipeline.speakers import apply_speaker_names

StageCallback = Callable[[str, float | None], None]
CancelCheck = Callable[[], bool]


class JobCancelledError(RuntimeError):
    """Raised when cancellation is requested while a pipeline stage runs."""


@dataclass(slots=True)
class PipelineResult:
    duration_ms: int
    asr_model: str
    speakers: list[SpeakerInfo]
    segments: list[Segment]
    warning: str | None = None


def _run_cancellable_child(
    cmd: list[str],
    *,
    is_cancelled: CancelCheck | None = None,
    on_stdout_line: Callable[[str], None] | None = None,
) -> subprocess.CompletedProcess[str]:
    """Run a child Python module, polling cancellation every second."""
    env = os.environ.copy()
    env.setdefault("PYANNOTE_METRICS_ENABLED", "0")
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )

    stdout_lines: list[str] = []
    if proc.stdout is not None:
        while True:
            if is_cancelled is not None and is_cancelled():
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                raise JobCancelledError("Job cancelled by user.")

            line = proc.stdout.readline()
            if line:
                stdout_lines.append(line)
                if on_stdout_line is not None:
                    on_stdout_line(line)
            elif proc.poll() is not None:
                break
            else:
                time.sleep(0.25)

    stderr = proc.stderr.read() if proc.stderr is not None else ""
    rc = proc.wait()
    return subprocess.CompletedProcess(cmd, rc, "".join(stdout_lines), stderr)


def _is_oom(res: subprocess.CompletedProcess[str]) -> bool:
    combined = (res.stderr + "\n" + res.stdout).lower()
    return "out of memory" in combined or "cuda error" in combined or "cublas" in combined



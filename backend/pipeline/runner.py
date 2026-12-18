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


def run_transcription_pipeline(
    source_path: Path,
    work_dir: Path,
    *,
    language_mode: LanguageMode = "auto",
    min_speakers: int | None = None,
    max_speakers: int | None = None,
    speaker_names: list[str] | None = None,
    speaker_map: dict[str, str] | None = None,
    asr_model: str = "large-v3",
    batch_size: int = 4,
    skip_playback_copy: bool = False,
    on_stage: StageCallback | None = None,
    is_cancelled: CancelCheck | None = None,
) -> PipelineResult:
    """Execute prepare -> transcribe -> diarize -> merge with isolated GPU stages."""

    def notify(stage: str, progress: float | None = None) -> None:
        if on_stage is not None:
            on_stage(stage, progress)

    def check_cancel() -> None:
        if is_cancelled is not None and is_cancelled():
            raise JobCancelledError("Job cancelled by user.")

    check_cancel()
    notify("prepare", None)
    prepared = prepare_audio(source_path, work_dir, skip_playback_copy=skip_playback_copy)
    check_cancel()

    # Stage 2: Transcribe in isolated child process
    notify("transcribe", 0.0)
    asr_json = work_dir / "asr.json"
    asr_cmd = [
        sys.executable,
        "-m",
        "backend.pipeline.asr",
        "--wav",
        str(prepared.wav_path),
        "--out",
        str(asr_json),
        "--language",
        language_mode,
        "--model",
        asr_model,
        "--compute-type",
        "int8_float16",
        "--batch-size",
        str(batch_size),
    ]

    def handle_asr_line(line: str) -> None:
        try:
            payload = json.loads(line)
            if "progress" in payload:
                notify("transcribe", float(payload["progress"]))
        except ValueError:
            pass

    res_asr = _run_cancellable_child(
        asr_cmd, is_cancelled=is_cancelled, on_stdout_line=handle_asr_line
    )
    if res_asr.returncode != 0 and _is_oom(res_asr):
        retry_cmd = [
            *asr_cmd[:-4],
            "--compute-type",
            "int8",
            "--batch-size",
            "1",
        ]
        res_asr = _run_cancellable_child(
            retry_cmd, is_cancelled=is_cancelled, on_stdout_line=handle_asr_line
        )
    if res_asr.returncode != 0:
        msg = res_asr.stderr.strip()[:400]
        raise PipelineError("transcribe_failed", f"Transcription failed: {msg}")

    asr_data = json.loads(asr_json.read_text(encoding="utf-8"))
    words = [
        Word(
            start_ms=w["start_ms"],
            end_ms=w["end_ms"],
            word=w["word"],
            confidence=w.get("confidence"),
        )
        for w in asr_data["words"]
    ]

    # Stage 3: Diarize in isolated child process with OOM fallback + non-fatal warning fallback
    check_cancel()
    notify("diarize", None)
    diar_json = work_dir / "diarize.json"
    base_diar = [
        sys.executable,
        "-m",
        "backend.pipeline.diarize",
        "--wav",
        str(prepared.wav_path),
        "--out",
        str(diar_json),
    ]
    if min_speakers is not None:
        base_diar.extend(["--min-speakers", str(min_speakers)])
    if max_speakers is not None:
        base_diar.extend(["--max-speakers", str(max_speakers)])

    warning: str | None = None
    turns: list[Turn] = []
    res_diar = _run_cancellable_child([*base_diar, "--device", "cuda"], is_cancelled=is_cancelled)
    if res_diar.returncode != 0 and _is_oom(res_diar):
        res_diar = _run_cancellable_child(
            [*base_diar, "--device", "cuda", "--embedding-batch-size", "4"],
            is_cancelled=is_cancelled,
        )
        if res_diar.returncode != 0:
            res_diar = _run_cancellable_child(
                [*base_diar, "--device", "cpu"], is_cancelled=is_cancelled
            )

    if res_diar.returncode == 0 and diar_json.is_file():
        diar_data = json.loads(diar_json.read_text(encoding="utf-8"))
        turns = [
            Turn(start_ms=t["start_ms"], end_ms=t["end_ms"], speaker=t["speaker"])
            for t in diar_data["turns"]
        ]
    else:
        warning = "Could not separate speakers. Transcript is complete."

    # Stage 4: Merge & Romanize
    check_cancel()
    notify("merge", None)
    segments = merge_words_and_turns(words, turns)

    seen_speakers: dict[str, SpeakerInfo] = {}
    for seg in segments:
        if seg.speaker_label not in seen_speakers:
            seen_speakers[seg.speaker_label] = SpeakerInfo(
                id="",
                label=seg.speaker_label,
                name=seg.speaker_name,
            )

    speakers, segments = apply_speaker_names(
        list(seen_speakers.values()),
        segments,
        positional_names=speaker_names,
        name_map=speaker_map,
    )

    return PipelineResult(
        duration_ms=prepared.duration_ms,
        asr_model=asr_data.get("model", asr_model),
        speakers=speakers,
        segments=segments,
        warning=warning,
    )

"""Audio validation and transcoding via ffprobe and ffmpeg."""

from __future__ import annotations

import subprocess
from pathlib import Path

from backend.pipeline.models import PipelineError, PreparedAudio

MAX_DURATION_SECONDS = 7200.0
MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024
ALLOWED_EXTENSIONS = {
    ".mp3",
    ".wav",
    ".m4a",
    ".aac",
    ".ogg",
    ".opus",
    ".flac",
    ".mp4",
    ".webm",
}


def probe_duration_seconds(media_path: Path) -> float:
    """Inspect audio/video duration with ffprobe without shell execution."""
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(media_path),
            ],
            capture_output=True,
            text=True,
            check=True,
            timeout=30,
        )
        duration = float(res.stdout.strip())
    except (subprocess.SubprocessError, ValueError, OSError) as exc:
        raise PipelineError(
            "unreadable_file",
            "Could not read audio stream from the uploaded file.",
        ) from exc

    if duration <= 0:
        raise PipelineError("unreadable_file", "Audio file has zero or invalid duration.")
    return duration


def prepare_audio(
    source_path: Path,
    work_dir: Path,
    *,
    max_duration_seconds: float = MAX_DURATION_SECONDS,
    skip_playback_copy: bool = False,
) -> PreparedAudio:
    """Validate duration and write 16 kHz mono WAV plus AAC playback copy."""
    if not source_path.is_file():
        raise PipelineError("unreadable_file", "Uploaded media file is missing.")
    if source_path.stat().st_size > MAX_FILE_BYTES:
        raise PipelineError("file_too_large", "File exceeds the 2 GB limit.")

    duration_s = probe_duration_seconds(source_path)
    if duration_s > max_duration_seconds:
        raise PipelineError("duration_exceeded", "Audio exceeds the 2-hour maximum duration.")

    work_dir.mkdir(parents=True, exist_ok=True)
    wav_path = work_dir / "model.wav"
    play_path = work_dir / "play.m4a"

    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-protocol_whitelist",
                "file,pipe",
                "-i",
                str(source_path),
                "-vn",
                "-acodec",
                "pcm_s16le",
                "-ar",
                "16000",
                "-ac",
                "1",
                str(wav_path),
            ],
            capture_output=True,
            text=True,
            check=True,
            timeout=600,
        )
        if not skip_playback_copy:
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-protocol_whitelist",
                    "file,pipe",
                    "-i",
                    str(source_path),
                    "-vn",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "128k",
                    "-movflags",
                    "+faststart",
                    str(play_path),
                ],
                capture_output=True,
                text=True,
                check=True,
                timeout=600,
            )
    except subprocess.SubprocessError as exc:
        raise PipelineError(
            "unreadable_file",
            "Failed to decode audio with ffmpeg.",
        ) from exc

    return PreparedAudio(
        wav_path=wav_path,
        play_path=play_path,
        duration_ms=int(round(duration_s * 1000)),
    )

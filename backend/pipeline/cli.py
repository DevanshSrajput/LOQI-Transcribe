"""Command-line interface for running the pipeline and renaming speakers."""

from __future__ import annotations

import argparse
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path

from backend.pipeline.export import render_export
from backend.pipeline.models import ExportFormat, PipelineError
from backend.pipeline.runner import run_transcription_pipeline
from backend.pipeline.speakers import (
    parse_speaker_map,
    parse_speaker_names,
    rename_saved_transcript,
)


def _infer_format(out_path: Path, explicit: str | None) -> ExportFormat:
    if explicit is not None:
        return explicit  # type: ignore[return-value]
    ext = out_path.suffix.lower().lstrip(".")
    if ext in ("txt", "srt", "json", "md"):
        return ext  # type: ignore[return-value]
    return "json"


def _main_rename(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        prog="transcriber rename",
        description="Rename speakers in an existing saved JSON or TXT transcript.",
    )
    parser.add_argument("input", help="Existing transcript file (.json or .txt)")
    parser.add_argument("--out", default=None, help="Output path (defaults to overwriting input)")
    parser.add_argument(
        "--speakers",
        default=None,
        help="Comma-separated positional names, e.g. 'SalesPerson,Customer'",
    )
    parser.add_argument(
        "--map",
        dest="speaker_map",
        default=None,
        help="Explicit mapping, e.g. '1=Customer,2=SalesPerson'",
    )
    parser.add_argument("--format", choices=("txt", "srt", "json", "md"), default=None)
    parser.add_argument("--script", choices=("mixed", "roman"), default="mixed")
    args = parser.parse_args(argv)

    pos = parse_speaker_names(args.speakers)
    mapping = parse_speaker_map(args.speaker_map)
    if not pos and not mapping:
        print("Error: Provide --speakers or --map to rename speakers.", file=sys.stderr)
        return 2

    out_path = Path(args.out) if args.out else None
    written = rename_saved_transcript(
        Path(args.input),
        out_path,
        positional_names=pos,
        name_map=mapping,
        fmt=args.format,
        script=args.script,
    )
    print(f"Updated speaker names in {written}")
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = list(sys.argv[1:] if argv is None else argv)
    if raw_argv and raw_argv[0] == "rename":
        return _main_rename(raw_argv[1:])

    parser = argparse.ArgumentParser(
        prog="transcriber",
        description="Transcribe and diarize local Hindi/English/Hinglish audio.",
    )
    parser.add_argument("input", help="Input audio/video file path")
    parser.add_argument("--out", required=True, help="Output file path (.json, .txt, .srt, .md)")
    parser.add_argument("--format", choices=("txt", "srt", "json", "md"), default=None)
    parser.add_argument("--script", choices=("mixed", "roman"), default="mixed")
    parser.add_argument("--language", choices=("auto", "hi", "en", "hinglish"), default="auto")
    parser.add_argument("--min-speakers", type=int, default=None)
    parser.add_argument("--max-speakers", type=int, default=None)
    parser.add_argument(
        "--speakers",
        default=None,
        help="Comma-separated positional speaker names, e.g. 'SalesPerson,Customer'",
    )
    parser.add_argument(
        "--speaker-map",
        default=None,
        help="Explicit speaker mapping, e.g. '1=SalesPerson,2=Customer'",
    )
    parser.add_argument("--model", default="large-v3")
    parser.add_argument("--batch-size", type=int, default=4)
    args = parser.parse_args(raw_argv)

    input_path = Path(args.input)
    out_path = Path(args.out)
    fmt = _infer_format(out_path, args.format)

    try:
        with tempfile.TemporaryDirectory(prefix="loqi_cli_") as tmp:
            result = run_transcription_pipeline(
                input_path,
                Path(tmp),
                language_mode=args.language,
                min_speakers=args.min_speakers,
                max_speakers=args.max_speakers,
                speaker_names=parse_speaker_names(args.speakers),
                speaker_map=parse_speaker_map(args.speaker_map),
                asr_model=args.model,
                batch_size=args.batch_size,
                skip_playback_copy=True,
                on_stage=lambda st, p: print(
                    f"[{st}]" + (f" {int(p * 100)}%" if p is not None else ""),
                    file=sys.stderr,
                ),
            )
    except PipelineError as exc:
        print(f"Error ({exc.code}): {exc.message}", file=sys.stderr)
        return 1

    if result.warning:
        print(f"Warning: {result.warning}", file=sys.stderr)

    content, _, _ = render_export(
        fmt,
        title=input_path.stem,
        created_at=datetime.now(UTC).isoformat(),
        duration_ms=result.duration_ms,
        recording_meta={
            "title": input_path.stem,
            "duration_ms": result.duration_ms,
            "language_mode": args.language,
            "asr_model": result.asr_model,
        },
        speakers=result.speakers,
        segments=result.segments,
        script=args.script,
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(content, encoding="utf-8")
    print(f"Saved {fmt.upper()} transcript to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

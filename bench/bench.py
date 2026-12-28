"""Phase 1 benchmark harness for comparing ASR setups, WER, DER, timing, and speed."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from backend.pipeline.asr import transcribe_wav
from backend.pipeline.diarize import diarize_wav
from backend.pipeline.merge import merge_words_and_turns
from backend.pipeline.models import Turn, Word
from backend.pipeline.prepare import prepare_audio
from backend.pipeline.romanize import romanize_text
from jiwer import wer
from pyannote.core import Annotation
from pyannote.core import Segment as PyannoteSegment
from pyannote.metrics.diarization import DiarizationErrorRate

CANDIDATE_SETUPS: dict[str, dict] = {
    "large-v3-hi-prompt": {
        "model": "large-v3",
        "language_mode": "hinglish",
        "batch_size": 4,
        "notes": "Whisper large-v3, language='hi', mixed-script initial_prompt",
    },
    "large-v3-multilingual": {
        "model": "large-v3",
        "language_mode": "auto",
        "batch_size": 1,
        "notes": "Whisper large-v3, auto language per segment",
    },
    "large-v3-turbo": {
        "model": "large-v3-turbo",
        "language_mode": "hinglish",
        "batch_size": 4,
        "notes": "Whisper large-v3-turbo faster-whisper",
    },
    "trelis-hinglish-preview": {
        "model": "Trelis/whisper-hinglish-preview",
        "language_mode": "hinglish",
        "batch_size": 1,
        "notes": "Requires CT2 conversion or transformers adapter; pin revision",
    },
    "shunyalabs-zero-stt-hinglish": {
        "model": "shunyalabs/zero-stt-hinglish",
        "language_mode": "hinglish",
        "batch_size": 1,
        "notes": "Check OpenRAIL terms; Whisper-medium Hinglish fine-tune",
    },
}


def load_rttm(rttm_path: Path) -> Annotation:
    """Parse an RTTM file into a pyannote Annotation."""
    ann = Annotation()
    for line in rttm_path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split()
        if len(parts) >= 8 and parts[0] == "SPEAKER":
            start = float(parts[3])
            dur = float(parts[4])
            speaker = parts[7]
            ann[PyannoteSegment(start, start + dur)] = speaker
    return ann


def turns_to_annotation(turns: list[Turn]) -> Annotation:
    """Convert millisecond Turns into a pyannote Annotation."""
    ann = Annotation()
    for t in turns:
        ann[PyannoteSegment(t.start_ms / 1000.0, t.end_ms / 1000.0)] = t.speaker
    return ann


def compute_start_timing_accuracy(
    ref_starts_ms: list[int],
    hyp_starts_ms: list[int],
    tolerance_ms: int = 500,
) -> float:
    """Return fraction of reference line start times matched within tolerance_ms."""
    if not ref_starts_ms:
        return 1.0
    if not hyp_starts_ms:
        return 0.0
    matched = sum(
        1
        for ref_t in ref_starts_ms
        if min(abs(ref_t - hyp_t) for hyp_t in hyp_starts_ms) <= tolerance_ms
    )
    return matched / len(ref_starts_ms)


def evaluate_clip_metrics(
    ref_text: str,
    hyp_text: str,
    *,
    ref_rttm: Path | None = None,
    hyp_turns: list[Turn] | None = None,
    ref_starts_ms: list[int] | None = None,
    hyp_starts_ms: list[int] | None = None,
) -> dict[str, float | None]:
    """Compute WER (as written + romanized), DER (0.25s collar), and timing accuracy."""
    wer_written = float(wer(ref_text, hyp_text))
    wer_roman = float(wer(romanize_text(ref_text), romanize_text(hyp_text)))

    der_val: float | None = None
    if ref_rttm is not None and hyp_turns is not None:
        metric = DiarizationErrorRate(collar=0.25, skip_overlap=False)
        der_val = float(metric(load_rttm(ref_rttm), turns_to_annotation(hyp_turns)))

    timing_ok: float | None = None
    if ref_starts_ms is not None and hyp_starts_ms is not None:
        timing_ok = compute_start_timing_accuracy(ref_starts_ms, hyp_starts_ms)

    return {
        "wer_written": round(wer_written, 4),
        "wer_romanized": round(wer_roman, 4),
        "der": round(der_val, 4) if der_val is not None else None,
        "start_within_0_5s": round(timing_ok, 4) if timing_ok is not None else None,
    }


def run_benchmark(
    clips_dir: Path, refs_dir: Path, setup_names: list[str], out_json: Path
) -> list[dict]:
    """Run selected ASR setups against reference clips and save report."""
    audio_files = sorted(
        p
        for p in clips_dir.iterdir()
        if p.is_file() and p.suffix.lower() in {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"}
    )
    if not audio_files:
        raise FileNotFoundError(f"No audio clips found in {clips_dir}")

    report: list[dict] = []
    work_root = clips_dir.parent / "_bench_work"
    for setup_name in setup_names:
        cfg = CANDIDATE_SETUPS[setup_name]
        for clip in audio_files:
            ref_txt_path = refs_dir / f"{clip.stem}.txt"
            if not ref_txt_path.is_file():
                continue
            ref_text = ref_txt_path.read_text(encoding="utf-8").strip()
            ref_rttm = refs_dir / f"{clip.stem}.rttm"
            ref_times_path = refs_dir / f"{clip.stem}.times.json"
            ref_starts = (
                json.loads(ref_times_path.read_text(encoding="utf-8"))
                if ref_times_path.is_file()
                else None
            )

            prep = prepare_audio(clip, work_root / clip.stem, skip_playback_copy=True)
            t0 = time.perf_counter()
            asr_res = transcribe_wav(
                prep.wav_path,
                language_mode=cfg["language_mode"],
                model_name=cfg["model"],
                batch_size=cfg["batch_size"],
            )
            diar_res = diarize_wav(prep.wav_path)
            elapsed = time.perf_counter() - t0

            words = [
                Word(w["start_ms"], w["end_ms"], w["word"], w.get("confidence"))
                for w in asr_res["words"]
            ]
            turns = [Turn(t["start_ms"], t["end_ms"], t["speaker"]) for t in diar_res["turns"]]
            segments = merge_words_and_turns(words, turns)
            hyp_text = " ".join(s.text for s in segments)
            hyp_starts = [s.start_ms for s in segments]

            metrics = evaluate_clip_metrics(
                ref_text,
                hyp_text,
                ref_rttm=ref_rttm if ref_rttm.is_file() else None,
                hyp_turns=turns,
                ref_starts_ms=ref_starts,
                hyp_starts_ms=hyp_starts,
            )
            dur_s = prep.duration_ms / 1000.0
            report.append(
                {
                    "setup": setup_name,
                    "clip": clip.name,
                    "duration_s": round(dur_s, 2),
                    "elapsed_s": round(elapsed, 2),
                    "projected_1h_min": round((elapsed / dur_s) * 60.0, 2) if dur_s > 0 else 0.0,
                    **metrics,
                }
            )

    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="LOQI-Transcribe Phase 1 Benchmark")
    parser.add_argument("--clips-dir", default="bench/audio")
    parser.add_argument("--refs-dir", default="bench/references")
    parser.add_argument("--out", default="data/bench_report.json")
    parser.add_argument(
        "--setups",
        nargs="*",
        default=["large-v3-hi-prompt", "large-v3-multilingual", "large-v3-turbo"],
        choices=list(CANDIDATE_SETUPS.keys()),
    )
    args = parser.parse_args(argv)
    try:
        results = run_benchmark(
            Path(args.clips_dir), Path(args.refs_dir), args.setups, Path(args.out)
        )
    except FileNotFoundError as exc:
        print(f"Benchmark skipped: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(results, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Unit tests for Phase 1 benchmark metric calculations."""

from pathlib import Path

from backend.pipeline.models import Turn
from bench.bench import compute_start_timing_accuracy, evaluate_clip_metrics


def test_benchmark_metrics_wer_der_and_timing(tmp_path: Path) -> None:
    rttm = tmp_path / "ref.rttm"
    rttm.write_text(
        "SPEAKER clip 1 0.000 2.000 <NA> <NA> SPEAKER_00 <NA> <NA>\n"
        "SPEAKER clip 1 2.000 2.000 <NA> <NA> SPEAKER_01 <NA> <NA>\n",
        encoding="utf-8",
    )
    metrics = evaluate_clip_metrics(
        "हाँ तो update दे दो",
        "haan to update de do",
        ref_rttm=rttm,
        hyp_turns=[Turn(0, 2000, "S1"), Turn(2000, 4000, "S2")],
        ref_starts_ms=[0, 2000],
        hyp_starts_ms=[150, 2300],
    )
    assert metrics["wer_written"] is not None and metrics["wer_written"] > 0.0
    assert metrics["wer_romanized"] == 0.0
    assert metrics["der"] == 0.0
    assert metrics["start_within_0_5s"] == 1.0
    assert compute_start_timing_accuracy([0, 5000], [100, 6000], 500) == 0.5

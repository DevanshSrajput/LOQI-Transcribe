"""Background job worker loop with startup recovery, heartbeat, and pipeline DI."""

from __future__ import annotations

import json
import logging
import os
import signal
import time
from collections.abc import Callable
from pathlib import Path

from backend.app.config import AppSettings, load_settings
from backend.app.db import (
    apply_migrations,
    claim_next_job,
    cleanup_orphan_media,
    get_connection,
    recover_stale_jobs,
    utc_now_iso,
)
from backend.app.security import new_id, resolve_within
from backend.pipeline.models import LanguageMode, PipelineError
from backend.pipeline.runner import JobCancelledError, PipelineResult, run_transcription_pipeline
from backend.pipeline.speakers import apply_speaker_names

logger = logging.getLogger("loqi.worker")

PipelineCallable = Callable[..., PipelineResult]


def write_heartbeat(heartbeat_path: Path) -> None:
    """Persist current UNIX timestamp for /api/health monitoring."""
    heartbeat_path.parent.mkdir(parents=True, exist_ok=True)
    heartbeat_path.write_text(f"{time.time():.3f}\n", encoding="utf-8")


def _persist_transcript_transaction(
    conn,
    *,
    recording_id: str,
    job_id: str,
    result: PipelineResult,
) -> None:
    """Write duration, speakers, segments, words, and job completion atomically."""
    now = utc_now_iso()
    speaker_id_by_label: dict[str, str] = {}
    with conn:
        conn.execute(
            "DELETE FROM speakers WHERE recording_id = ?",
            (recording_id,),
        )
        conn.execute(
            "DELETE FROM segments WHERE recording_id = ?",
            (recording_id,),
        )
        conn.execute(
            "UPDATE recordings SET duration_ms = ? WHERE id = ?",
            (result.duration_ms, recording_id),
        )
        for spk in result.speakers:
            spk_id = spk.id or new_id("s")
            speaker_id_by_label[spk.label] = spk_id
            conn.execute(
                "INSERT INTO speakers (id, recording_id, label, name) VALUES (?, ?, ?, ?)",
                (spk_id, recording_id, spk.label, spk.name),
            )

        for seg in result.segments:
            seg_id = seg.id or new_id("g")
            spk_id = speaker_id_by_label[seg.speaker_label]
            conn.execute(
                """
                INSERT INTO segments (
                    id, recording_id, speaker_id, start_ms, end_ms,
                    text, text_roman, original_text, revision
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    seg_id,
                    recording_id,
                    spk_id,
                    seg.start_ms,
                    seg.end_ms,
                    seg.text,
                    seg.text_roman,
                    seg.original_text,
                ),
            )
            if seg.words:
                conn.executemany(
                    """
                    INSERT INTO words (segment_id, position, start_ms, end_ms, word, confidence)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    [
                        (seg_id, pos, w.start_ms, w.end_ms, w.word, w.confidence)
                        for pos, w in enumerate(seg.words)
                    ],
                )

        conn.execute(
            """
            UPDATE jobs
            SET status = 'done',
                stage = 'merge',
                progress = 1.0,
                warning = ?,
                asr_model = ?,
                finished_at = ?
            WHERE id = ?
            """,
            (result.warning, result.asr_model, now, job_id),
        )


def process_one_job(
    settings: AppSettings,
    *,
    pipeline_fn: PipelineCallable = run_transcription_pipeline,
) -> bool:
    """Claim and process a single queued job. Return True if a job was processed."""
    conn = get_connection(settings.db_path)
    try:
        job = claim_next_job(conn)
        if job is None:
            return False

        job_id = job["id"]
        recording_id = job["recording_id"]
        rec = conn.execute(
            "SELECT * FROM recordings WHERE id = ?", (recording_id,)
        ).fetchone()
        if rec is None:
            with conn:
                conn.execute(
                    "UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
                    ("Recording metadata missing.", utc_now_iso(), job_id),
                )
            return True

        work_dir = resolve_within(settings.media_dir, recording_id)
        source_path = resolve_within(work_dir, f"source.{rec['ext']}")
        lang_mode: LanguageMode = rec["language_mode"]

        def on_stage(stage: str, progress: float | None) -> None:
            write_heartbeat(settings.heartbeat_path)
            with conn:
                conn.execute(
                    "UPDATE jobs SET stage = ?, progress = ? WHERE id = ?",
                    (stage, progress, job_id),
                )

        def is_cancelled() -> bool:
            write_heartbeat(settings.heartbeat_path)
            row = conn.execute(
                "SELECT cancel_requested FROM jobs WHERE id = ?", (job_id,)
            ).fetchone()
            return bool(row and row["cancel_requested"])

        try:
            custom_names: list[str] = []
            raw_sn = rec["speaker_names_json"] if "speaker_names_json" in rec.keys() else None
            if raw_sn:
                try:
                    loaded = json.loads(raw_sn)
                    if isinstance(loaded, list):
                        custom_names = [str(x).strip() for x in loaded if str(x).strip()]
                except ValueError:
                    pass

            result = pipeline_fn(
                source_path,
                work_dir,
                language_mode=lang_mode,
                min_speakers=rec["min_speakers"],
                max_speakers=rec["max_speakers"],
                asr_model=job["asr_model"] or settings.asr_model,
                batch_size=settings.asr_batch_size,
                on_stage=on_stage,
                is_cancelled=is_cancelled,
            )
            if custom_names:
                result.speakers, result.segments = apply_speaker_names(
                    result.speakers,
                    result.segments,
                    positional_names=custom_names,
                )
            _persist_transcript_transaction(
                conn,
                recording_id=recording_id,
                job_id=job_id,
                result=result,
            )
        except JobCancelledError:
            with conn:
                conn.execute(
                    "UPDATE jobs SET status = 'cancelled', finished_at = ? WHERE id = ?",
                    (utc_now_iso(), job_id),
                )
        except PipelineError as exc:
            logger.warning("Job %s failed (%s): %s", job_id, exc.code, exc.message)
            with conn:
                conn.execute(
                    "UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
                    (exc.message, utc_now_iso(), job_id),
                )
        except Exception as exc:
            logger.exception("Unexpected worker error on job %s", job_id)
            with conn:
                conn.execute(
                    "UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
                    (f"Processing failed: {exc}", utc_now_iso(), job_id),
                )
        return True
    finally:
        conn.close()


def run_worker_loop(
    settings: AppSettings | None = None,
    *,
    poll_interval_s: float = 1.5,
    pipeline_fn: PipelineCallable = run_transcription_pipeline,
) -> None:
    """Run startup recovery and continuously poll for queued jobs."""
    cfg = settings or load_settings()
    if cfg.offline:
        os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"

    apply_migrations(cfg.db_path)
    conn = get_connection(cfg.db_path)
    try:
        requeued, failed = recover_stale_jobs(conn)
        cleaned = cleanup_orphan_media(conn, cfg.media_dir)
        logger.info(
            "Worker startup recovery: requeued=%d failed_max_attempts=%d orphan_dirs=%d",
            requeued,
            failed,
            cleaned,
        )
    finally:
        conn.close()

    running = True

    def _handle_stop(_signum, _frame) -> None:
        nonlocal running
        running = False

    signal.signal(signal.SIGINT, _handle_stop)
    signal.signal(signal.SIGTERM, _handle_stop)

    while running:
        write_heartbeat(cfg.heartbeat_path)
        did_work = process_one_job(cfg, pipeline_fn=pipeline_fn)
        if not did_work:
            time.sleep(poll_interval_s)

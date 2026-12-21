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



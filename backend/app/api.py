"""FastAPI application implementing /api endpoints from Backend_Schema.md."""

from __future__ import annotations

import json
import re
import shutil
from collections.abc import Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.app.config import AppSettings, load_settings
from backend.app.db import apply_migrations, get_connection, utc_now_iso
from backend.app.health import get_health_status
from backend.app.security import (
    HostAndAuthMiddleware,
    new_id,
    resolve_within,
    safe_extension,
)
from backend.pipeline.export import render_export
from backend.pipeline.models import ExportFormat, ScriptMode, Segment, SpeakerInfo, Word
from backend.pipeline.prepare import MAX_FILE_BYTES
from backend.pipeline.romanize import romanize_text
from backend.pipeline.speakers import parse_speaker_names

_RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")


class ApiError(Exception):
    """Domain API error serialized using the uniform error envelope."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class PatchSegmentBody(BaseModel):
    text: str | None = None
    speaker_id: str | None = None
    new_speaker: str | None = None
    revision: int = Field(ge=0)


class PatchSpeakerBody(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class MergeSpeakerBody(BaseModel):
    into_id: str = Field(min_length=1)


class SpeakerUpdateItem(BaseModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1, max_length=120)


class BatchPatchSpeakersBody(BaseModel):
    speakers: list[SpeakerUpdateItem] = Field(min_length=1)


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message}},
    )


def _row_to_recording_payload(conn, rec_row) -> dict:
    job = conn.execute(
        """
        SELECT * FROM jobs
        WHERE recording_id = ?
        ORDER BY created_at DESC
        LIMIT 1
        """,
        (rec_row["id"],),
    ).fetchone()
    speaker_count = conn.execute(
        "SELECT COUNT(*) AS cnt FROM speakers WHERE recording_id = ?",
        (rec_row["id"],),
    ).fetchone()["cnt"]

    queue_position: int | None = None
    if job is not None and job["status"] == "queued":
        pos_row = conn.execute(
            """
            SELECT COUNT(*) AS pos FROM jobs
            WHERE status = 'queued' AND created_at <= ?
            """,
            (job["created_at"],),
        ).fetchone()
        queue_position = int(pos_row["pos"])

    job_dict = dict(job) if job is not None else None
    if job_dict is not None:
        job_dict["queue_position"] = queue_position

    return {
        **dict(rec_row),
        "speaker_count": int(speaker_count),
        "job": job_dict,
    }


def _load_transcript_parts(
    conn, recording_id: str, *, include_words: bool = False
) -> tuple[list[SpeakerInfo], list[Segment]]:
    speaker_rows = conn.execute(
        "SELECT id, label, name FROM speakers WHERE recording_id = ? ORDER BY rowid ASC",
        (recording_id,),
    ).fetchall()
    speakers = [SpeakerInfo(id=r["id"], label=r["label"], name=r["name"]) for r in speaker_rows]
    spk_by_id = {s.id: s for s in speakers}

    seg_rows = conn.execute(
        """
        SELECT * FROM segments
        WHERE recording_id = ?
        ORDER BY start_ms ASC
        """,
        (recording_id,),
    ).fetchall()

    words_by_seg: dict[str, list[Word]] = {}
    if include_words and seg_rows:
        word_rows = conn.execute(
            """
            SELECT w.segment_id, w.start_ms, w.end_ms, w.word, w.confidence
            FROM words w
            JOIN segments s ON s.id = w.segment_id
            WHERE s.recording_id = ?
            ORDER BY w.segment_id, w.position ASC
            """,
            (recording_id,),
        ).fetchall()
        for wr in word_rows:
            words_by_seg.setdefault(wr["segment_id"], []).append(
                Word(
                    start_ms=wr["start_ms"],
                    end_ms=wr["end_ms"],
                    word=wr["word"],
                    confidence=wr["confidence"],
                )
            )

    segments: list[Segment] = []
    for r in seg_rows:
        spk = spk_by_id.get(r["speaker_id"])
        segments.append(
            Segment(
                id=r["id"],
                speaker_id=r["speaker_id"],
                speaker_label=spk.label if spk else "SPEAKER_00",
                speaker_name=spk.name if spk else "Speaker 1",
                start_ms=r["start_ms"],
                end_ms=r["end_ms"],
                text=r["text"],
                text_roman=r["text_roman"],
                original_text=r["original_text"],
                revision=r["revision"],
                words=words_by_seg.get(r["id"], []),
            )
        )
    return speakers, segments


def create_app(
    settings: AppSettings | None = None,
    *,
    frontend_dist_dir: Path | None = None,
) -> FastAPI:
    """Create and configure the FastAPI application."""
    cfg = settings or load_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        cfg.media_dir.mkdir(parents=True, exist_ok=True)
        apply_migrations(cfg.db_path)
        yield

    app = FastAPI(title="LOQI-Transcribe API", version="0.1.0", lifespan=lifespan)
    app.state.settings = cfg
    app.add_middleware(HostAndAuthMiddleware, settings=cfg)

    @app.exception_handler(ApiError)
    async def handle_api_error(_req: Request, exc: ApiError) -> JSONResponse:
        return _error_response(exc.status_code, exc.code, exc.message)

    @app.exception_handler(HTTPException)
    async def handle_http_exception(_req: Request, exc: HTTPException) -> JSONResponse:
        return _error_response(exc.status_code, "http_error", str(exc.detail))


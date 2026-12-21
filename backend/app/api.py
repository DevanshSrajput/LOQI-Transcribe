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

    @app.post("/api/recordings", status_code=201)
    async def create_recording(
        file: UploadFile = File(...),  # noqa: B008
        title: str | None = Form(default=None),
        language_mode: Literal["auto", "hi", "en", "hinglish"] = Form(default="auto"),
        min_speakers: int | None = Form(default=None),
        max_speakers: int | None = Form(default=None),
        speaker_names: str | None = Form(default=None),
    ) -> dict:
        ext = safe_extension(file.filename or "")
        if ext is None:
            raise ApiError(
                400,
                "unsupported_format",
                "Unsupported file type. Allowed: mp3, wav, m4a, aac, ogg, opus, flac, mp4, webm.",
            )
        if min_speakers is not None and min_speakers < 1:
            raise ApiError(400, "invalid_speakers", "min_speakers must be >= 1.")
        if (
            min_speakers is not None
            and max_speakers is not None
            and max_speakers < min_speakers
        ):
            raise ApiError(400, "invalid_speakers", "max_speakers must be >= min_speakers.")

        rec_id = new_id("r")
        job_id = new_id("j")
        media_folder = resolve_within(cfg.media_dir, rec_id)
        media_folder.mkdir(parents=True, exist_ok=True)
        dest_path = resolve_within(media_folder, f"source{ext}")

        total_bytes = 0
        try:
            with dest_path.open("wb") as out:
                while chunk := await file.read(1024 * 1024):
                    total_bytes += len(chunk)
                    if total_bytes > MAX_FILE_BYTES:
                        raise ApiError(413, "file_too_large", "File exceeds the 2 GB limit.")
                    out.write(chunk)
        except Exception:
            shutil.rmtree(media_folder, ignore_errors=True)
            raise
        finally:
            await file.close()

        if total_bytes == 0:
            shutil.rmtree(media_folder, ignore_errors=True)
            raise ApiError(400, "empty_file", "Uploaded file is empty.")

        clean_title = (title or Path(file.filename or "Untitled").stem).strip() or "Untitled"
        original_name = Path(file.filename or f"upload{ext}").name
        now = utc_now_iso()

        parsed_speaker_names: list[str] = []
        if speaker_names and speaker_names.strip():
            raw_sn = speaker_names.strip()
            if raw_sn.startswith("["):
                try:
                    loaded = json.loads(raw_sn)
                    if isinstance(loaded, list):
                        parsed_speaker_names = [str(x).strip() for x in loaded if str(x).strip()]
                except json.JSONDecodeError:
                    parsed_speaker_names = parse_speaker_names(raw_sn)
            else:
                parsed_speaker_names = parse_speaker_names(raw_sn)
        speaker_names_json = (
            json.dumps(parsed_speaker_names, ensure_ascii=False)
            if parsed_speaker_names
            else None
        )

        conn = get_connection(cfg.db_path)
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO recordings (
                        id, title, original_name, ext, size_bytes,
                        language_mode, min_speakers, max_speakers,
                        speaker_names_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        rec_id,
                        clean_title,
                        original_name,
                        ext.lstrip("."),
                        total_bytes,
                        language_mode,
                        min_speakers,
                        max_speakers,
                        speaker_names_json,
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO jobs (id, recording_id, status, asr_model, created_at)
                    VALUES (?, ?, 'queued', ?, ?)
                    """,
                    (job_id, rec_id, cfg.asr_model, now),
                )
            rec = conn.execute("SELECT * FROM recordings WHERE id = ?", (rec_id,)).fetchone()
            return _row_to_recording_payload(conn, rec)
        finally:
            conn.close()

    @app.get("/api/recordings")
    def list_recordings() -> list[dict]:
        conn = get_connection(cfg.db_path)
        try:
            rows = conn.execute(
                "SELECT * FROM recordings ORDER BY created_at DESC"
            ).fetchall()
            return [_row_to_recording_payload(conn, r) for r in rows]
        finally:
            conn.close()

    @app.get("/api/recordings/{recording_id}")
    def get_recording(recording_id: str) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            row = conn.execute(
                "SELECT * FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if row is None:
                raise ApiError(404, "not_found", "Recording not found.")
            return _row_to_recording_payload(conn, row)
        finally:
            conn.close()

    @app.delete("/api/recordings/{recording_id}", status_code=204)
    def delete_recording(recording_id: str) -> Response:
        conn = get_connection(cfg.db_path)
        try:
            row = conn.execute(
                "SELECT id FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if row is None:
                raise ApiError(404, "not_found", "Recording not found.")
            active = conn.execute(
                """
                SELECT id FROM jobs
                WHERE recording_id = ? AND status IN ('queued', 'running')
                """,
                (recording_id,),
            ).fetchone()
            if active is not None:
                raise ApiError(
                    409,
                    "job_active",
                    "Cancel the active job before deleting this recording.",
                )
            with conn:
                conn.execute("DELETE FROM recordings WHERE id = ?", (recording_id,))
        finally:
            conn.close()

        media_folder = resolve_within(cfg.media_dir, recording_id)
        shutil.rmtree(media_folder, ignore_errors=True)
        return Response(status_code=204)

    @app.get("/api/recordings/{recording_id}/audio")
    def stream_audio(recording_id: str, request: Request) -> Response:
        conn = get_connection(cfg.db_path)
        try:
            row = conn.execute(
                "SELECT id, ext FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if row is None:
                raise ApiError(404, "not_found", "Recording not found.")
            ext = row["ext"]
        finally:
            conn.close()

        media_folder = resolve_within(cfg.media_dir, recording_id)
        play_path = resolve_within(media_folder, "play.m4a")
        media_type = "audio/mp4"
        if not play_path.is_file():
            play_path = resolve_within(media_folder, f"source.{ext}")
            media_type = "application/octet-stream"
        if not play_path.is_file():
            raise ApiError(404, "audio_missing", "Audio file is not available on disk.")

        file_size = play_path.stat().st_size
        range_header = request.headers.get("range")
        if not range_header:
            return FileResponse(
                path=play_path,
                media_type=media_type,
                headers={"Accept-Ranges": "bytes"},
            )

        match = _RANGE_RE.fullmatch(range_header.strip())
        if not match:
            raise ApiError(416, "invalid_range", "Malformed Range header.")
        start_s, end_s = match.groups()
        start = int(start_s) if start_s else 0
        end = int(end_s) if end_s else file_size - 1
        end = min(end, file_size - 1)
        if start < 0 or start > end or start >= file_size:
            return Response(
                status_code=416,
                headers={"Content-Range": f"bytes */{file_size}"},
            )

        length = end - start + 1

        def iter_range() -> Iterator[bytes]:
            with play_path.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    remaining -= len(chunk)
                    yield chunk

        return StreamingResponse(
            iter_range(),
            status_code=206,
            media_type=media_type,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
            },
        )

    @app.get("/api/recordings/{recording_id}/transcript")
    def get_transcript(recording_id: str) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            rec = conn.execute(
                "SELECT id FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if rec is None:
                raise ApiError(404, "not_found", "Recording not found.")
            speakers, segments = _load_transcript_parts(conn, recording_id)
            return {
                "recording_id": recording_id,
                "speakers": [{"id": s.id, "name": s.name} for s in speakers],
                "segments": [
                    {
                        "id": seg.id,
                        "speaker_id": seg.speaker_id,
                        "start_ms": seg.start_ms,
                        "end_ms": seg.end_ms,
                        "text": seg.text,
                        "text_roman": seg.text_roman,
                        "revision": seg.revision,
                    }
                    for seg in segments
                ],
            }
        finally:
            conn.close()

    @app.post("/api/recordings/{recording_id}/cancel", status_code=202)
    def cancel_recording(recording_id: str) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            job = conn.execute(
                """
                SELECT * FROM jobs
                WHERE recording_id = ? AND status IN ('queued', 'running')
                ORDER BY created_at DESC
                LIMIT 1
                """,
                (recording_id,),
            ).fetchone()
            if job is None:
                raise ApiError(409, "no_active_job", "No active job to cancel.")
            now = utc_now_iso()
            with conn:
                if job["status"] == "queued":
                    conn.execute(
                        """
                        UPDATE jobs
                        SET status = 'cancelled', cancel_requested = 1, finished_at = ?
                        WHERE id = ?
                        """,
                        (now, job["id"]),
                    )
                else:
                    conn.execute(
                        "UPDATE jobs SET cancel_requested = 1 WHERE id = ?",
                        (job["id"],),
                    )
            return {"status": "accepted", "job_id": job["id"]}
        finally:
            conn.close()

    @app.post("/api/recordings/{recording_id}/retry", status_code=202)
    def retry_recording(recording_id: str) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            rec = conn.execute(
                "SELECT id FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if rec is None:
                raise ApiError(404, "not_found", "Recording not found.")
            latest = conn.execute(
                """
                SELECT * FROM jobs
                WHERE recording_id = ?
                ORDER BY created_at DESC
                LIMIT 1
                """,
                (recording_id,),
            ).fetchone()
            if latest is None or latest["status"] not in ("failed", "cancelled"):
                raise ApiError(
                    409,
                    "retry_not_allowed",
                    "Only failed or cancelled jobs can be retried.",
                )
            job_id = new_id("j")
            now = utc_now_iso()
            with conn:
                conn.execute(
                    """
                    INSERT INTO jobs (id, recording_id, status, asr_model, created_at)
                    VALUES (?, ?, 'queued', ?, ?)
                    """,
                    (job_id, recording_id, cfg.asr_model, now),
                )
            return {"status": "accepted", "job_id": job_id}
        finally:
            conn.close()

    @app.patch("/api/segments/{segment_id}")
    def patch_segment(segment_id: str, body: PatchSegmentBody) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            seg = conn.execute(
                "SELECT * FROM segments WHERE id = ?", (segment_id,)
            ).fetchone()
            if seg is None:
                raise ApiError(404, "not_found", "Segment not found.")
            if seg["revision"] != body.revision:
                raise ApiError(
                    409,
                    "stale_revision",
                    "This line changed elsewhere. Reload it before saving.",
                )

            rec_id = seg["recording_id"]
            next_text = body.text if body.text is not None else seg["text"]
            next_roman = (
                romanize_text(next_text) if body.text is not None else seg["text_roman"]
            )
            next_speaker_id = seg["speaker_id"]

            with conn:
                if body.new_speaker is not None and body.new_speaker.strip():
                    new_name = body.new_speaker.strip()
                    next_speaker_id = new_id("s")
                    conn.execute(
                        """
                        INSERT INTO speakers (id, recording_id, label, name)
                        VALUES (?, ?, ?, ?)
                        """,
                        (next_speaker_id, rec_id, f"CUSTOM_{next_speaker_id}", new_name),
                    )
                elif body.speaker_id is not None:
                    spk = conn.execute(
                        "SELECT id, recording_id FROM speakers WHERE id = ?",
                        (body.speaker_id,),
                    ).fetchone()
                    if spk is None or spk["recording_id"] != rec_id:
                        raise ApiError(
                            400,
                            "invalid_speaker",
                            "Target speaker must belong to the same recording.",
                        )
                    next_speaker_id = spk["id"]

                cur = conn.execute(
                    """
                    UPDATE segments
                    SET text = ?, text_roman = ?, speaker_id = ?, revision = revision + 1
                    WHERE id = ? AND revision = ?
                    """,
                    (next_text, next_roman, next_speaker_id, segment_id, body.revision),
                )
                if cur.rowcount == 0:
                    raise ApiError(409, "stale_revision", "Segment revision conflict.")

            updated = conn.execute(
                "SELECT * FROM segments WHERE id = ?", (segment_id,)
            ).fetchone()
            return dict(updated)
        finally:
            conn.close()

    @app.patch("/api/speakers/{speaker_id}")
    def patch_speaker(speaker_id: str, body: PatchSpeakerBody) -> dict:
        clean_name = body.name.strip()
        if not clean_name:
            raise ApiError(400, "invalid_name", "Speaker name cannot be empty.")
        conn = get_connection(cfg.db_path)
        try:
            with conn:
                cur = conn.execute(
                    "UPDATE speakers SET name = ? WHERE id = ?",
                    (clean_name, speaker_id),
                )
                if cur.rowcount == 0:
                    raise ApiError(404, "not_found", "Speaker not found.")
            row = conn.execute(
                "SELECT id, recording_id, label, name FROM speakers WHERE id = ?",
                (speaker_id,),
            ).fetchone()
            return dict(row)
        finally:
            conn.close()

    @app.patch("/api/recordings/{recording_id}/speakers")
    def batch_patch_speakers(recording_id: str, body: BatchPatchSpeakersBody) -> dict:
        conn = get_connection(cfg.db_path)
        try:
            rec = conn.execute(
                "SELECT id FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if rec is None:
                raise ApiError(404, "not_found", "Recording not found.")

            existing_ids = {
                row["id"]
                for row in conn.execute(
                    "SELECT id FROM speakers WHERE recording_id = ?",
                    (recording_id,),
                ).fetchall()
            }
            updates: list[tuple[str, str]] = []
            for item in body.speakers:
                clean_name = item.name.strip()
                if not clean_name:
                    raise ApiError(400, "invalid_name", "Speaker name cannot be empty.")
                if item.id not in existing_ids:
                    raise ApiError(
                        400,
                        "invalid_speaker",
                        "All speakers must belong to this recording.",
                    )
                updates.append((clean_name, item.id))

            with conn:
                conn.executemany(
                    "UPDATE speakers SET name = ? WHERE id = ?",
                    updates,
                )

            rows = conn.execute(
                "SELECT id, name FROM speakers WHERE recording_id = ? ORDER BY rowid ASC",
                (recording_id,),
            ).fetchall()
            return {
                "recording_id": recording_id,
                "speakers": [{"id": r["id"], "name": r["name"]} for r in rows],
            }
        finally:
            conn.close()

    @app.post("/api/speakers/{speaker_id}/merge")
    def merge_speaker(speaker_id: str, body: MergeSpeakerBody) -> dict:
        if speaker_id == body.into_id:
            raise ApiError(400, "invalid_merge", "Cannot merge a speaker into itself.")
        conn = get_connection(cfg.db_path)
        try:
            src = conn.execute(
                "SELECT * FROM speakers WHERE id = ?", (speaker_id,)
            ).fetchone()
            dst = conn.execute(
                "SELECT * FROM speakers WHERE id = ?", (body.into_id,)
            ).fetchone()
            if src is None or dst is None:
                raise ApiError(404, "not_found", "Speaker not found.")
            if src["recording_id"] != dst["recording_id"]:
                raise ApiError(
                    400,
                    "cross_recording_merge",
                    "Both speakers must belong to the same recording.",
                )

            rec_id = src["recording_id"]
            with conn:
                conn.execute(
                    """
                    UPDATE segments
                    SET speaker_id = ?, revision = revision + 1
                    WHERE recording_id = ? AND speaker_id = ?
                    """,
                    (dst["id"], rec_id, src["id"]),
                )
                conn.execute("DELETE FROM speakers WHERE id = ?", (src["id"],))

            speakers, segments = _load_transcript_parts(conn, rec_id)
            return {
                "recording_id": rec_id,
                "speakers": [{"id": s.id, "name": s.name} for s in speakers],
                "segments": [
                    {
                        "id": seg.id,
                        "speaker_id": seg.speaker_id,
                        "start_ms": seg.start_ms,
                        "end_ms": seg.end_ms,
                        "text": seg.text,
                        "text_roman": seg.text_roman,
                        "revision": seg.revision,
                    }
                    for seg in segments
                ],
            }
        finally:
            conn.close()

    @app.get("/api/recordings/{recording_id}/export")
    def export_recording(
        recording_id: str,
        fmt: Annotated[ExportFormat, Query(alias="format")] = "txt",
        script: Annotated[ScriptMode, Query()] = "mixed",
    ) -> Response:
        conn = get_connection(cfg.db_path)
        try:
            rec = conn.execute(
                "SELECT * FROM recordings WHERE id = ?", (recording_id,)
            ).fetchone()
            if rec is None:
                raise ApiError(404, "not_found", "Recording not found.")
            speakers, segments = _load_transcript_parts(
                conn, recording_id, include_words=(fmt in ("srt", "json"))
            )
            content, media_type, ext = render_export(
                fmt,
                title=rec["title"],
                created_at=rec["created_at"],
                duration_ms=rec["duration_ms"],
                recording_meta=dict(rec),
                speakers=speakers,
                segments=segments,
                script=script,
            )
            safe_slug = re.sub(r"[^A-Za-z0-9._-]+", "_", rec["title"]).strip("_") or rec["id"]
            return Response(
                content=content,
                media_type=media_type,
                headers={
                    "Content-Disposition": f'attachment; filename="{safe_slug}.{ext}"'
                },
            )
        finally:
            conn.close()

    @app.get("/api/health")
    def health() -> dict:
        return get_health_status(cfg.heartbeat_path, cfg.asr_model)

    dist_dir = frontend_dist_dir or (Path(__file__).resolve().parents[2] / "frontend" / "dist")
    if dist_dir.is_dir():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        fonts_dir = dist_dir / "fonts"
        if fonts_dir.is_dir():
            app.mount("/fonts", StaticFiles(directory=str(fonts_dir)), name="fonts")

        @app.get("/{full_path:path}")
        def serve_spa(full_path: str):
            if full_path.startswith("api"):
                raise ApiError(404, "not_found", "API route not found.")
            candidate = dist_dir / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


def create_default_app() -> FastAPI:
    return create_app()

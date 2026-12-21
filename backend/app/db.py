"""SQLite connection management, numbered migrations, and worker queue primitives."""

from __future__ import annotations

import shutil
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"
MAX_JOB_ATTEMPTS = 3


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(UTC).isoformat()


def get_connection(db_path: Path) -> sqlite3.Connection:
    """Open SQLite connection enforcing WAL mode and foreign key constraints."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


def apply_migrations(db_path: Path) -> int:
    """Apply pending numbered .sql migrations tracked by PRAGMA user_version."""
    conn = get_connection(db_path)
    try:
        current_version = int(conn.execute("PRAGMA user_version;").fetchone()[0])
        sql_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
        for sql_file in sql_files:
            prefix = sql_file.name.split("_", 1)[0]
            if not prefix.isdigit():
                continue
            target_version = int(prefix)
            if target_version <= current_version:
                continue
            script = sql_file.read_text(encoding="utf-8")
            with conn:
                conn.executescript(script)
                conn.execute(f"PRAGMA user_version = {target_version};")
            current_version = target_version
        return current_version
    finally:
        conn.close()


def recover_stale_jobs(conn: sqlite3.Connection) -> tuple[int, int]:
    """Reset interrupted running jobs on startup (or fail if >= MAX_JOB_ATTEMPTS)."""
    now = utc_now_iso()
    with conn:
        failed_cur = conn.execute(
            """
            UPDATE jobs
            SET status = 'failed',
                error = 'Job failed after exceeding maximum restart attempts.',
                finished_at = ?
            WHERE status = 'running' AND attempts >= ?
            """,
            (now, MAX_JOB_ATTEMPTS),
        )
        requeued_cur = conn.execute(
            """
            UPDATE jobs
            SET status = 'queued',
                stage = NULL,
                progress = NULL,
                started_at = NULL
            WHERE status = 'running' AND attempts < ?
            """,
            (MAX_JOB_ATTEMPTS,),
        )
    return requeued_cur.rowcount, failed_cur.rowcount


def claim_next_job(conn: sqlite3.Connection) -> sqlite3.Row | None:
    """Atomically claim the oldest queued job using SQLite RETURNING."""
    now = utc_now_iso()
    with conn:
        row = conn.execute(
            """
            UPDATE jobs
            SET status = 'running',
                started_at = ?,
                attempts = attempts + 1
            WHERE id = (
                SELECT id FROM jobs
                WHERE status = 'queued'
                ORDER BY created_at ASC
                LIMIT 1
            )
            RETURNING *
            """,
            (now,),
        ).fetchone()
    return row


def cleanup_orphan_media(conn: sqlite3.Connection, media_root: Path) -> int:
    """Remove media subfolders that have no corresponding recording row."""
    if not media_root.is_dir():
        return 0
    existing_ids = {
        row["id"] for row in conn.execute("SELECT id FROM recordings").fetchall()
    }
    removed = 0
    for child in media_root.iterdir():
        if child.is_dir() and child.name not in existing_ids:
            shutil.rmtree(child, ignore_errors=True)
            removed += 1
    return removed

"""Security helpers: Host validation, LAN passcode enforcement, and safe file paths."""

from __future__ import annotations

import hmac
from pathlib import Path
from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from backend.app.config import LAN_BIND_ALL, AppSettings
from backend.pipeline.prepare import ALLOWED_EXTENSIONS

LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1", "[::1]"}


def new_id(prefix: str) -> str:
    """Generate an opaque internal ID safe for paths and URLs."""
    return f"{prefix}_{uuid4().hex[:16]}"


def safe_extension(filename: str) -> str | None:
    """Return normalized allowed extension or None if invalid."""
    ext = Path(filename or "").suffix.lower()
    return ext if ext in ALLOWED_EXTENSIONS else None


def resolve_within(base_dir: Path, *parts: str) -> Path:
    """Resolve child path and guarantee it remains inside base_dir."""
    root = base_dir.resolve()
    target = root.joinpath(*parts).resolve()
    if target != root and root not in target.parents:
        raise ValueError("Path escapes allowed storage root.")
    return target


def _extract_host_only(raw_host: str) -> str:
    host = raw_host.strip().lower()
    if host.startswith("["):
        end = host.find("]")
        return host[: end + 1] if end != -1 else host
    return host.split(":", 1)[0]



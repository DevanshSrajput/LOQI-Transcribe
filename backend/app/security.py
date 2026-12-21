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


class HostAndAuthMiddleware(BaseHTTPMiddleware):
    """Reject unknown Host headers and enforce optional LAN passcode."""

    def __init__(self, app, settings: AppSettings) -> None:
        super().__init__(app)
        self.settings = settings

    async def dispatch(self, request: Request, call_next):
        raw_host = request.headers.get("host", "")
        host_only = _extract_host_only(raw_host)

        allowed_hosts = set(LOOPBACK_HOSTS)
        if self.settings.allow_test_hosts:
            allowed_hosts.add("testserver")
        if self.settings.lan_mode and self.settings.host not in (LAN_BIND_ALL, ""):
            allowed_hosts.add(self.settings.host.lower())

        # In LAN mode bound to 0.0.0.0, allow LAN hostnames/IPs once passcode verifies;
        # in local-only mode, strictly enforce loopback Host headers.
        if not self.settings.lan_mode and host_only not in allowed_hosts:
            return JSONResponse(
                status_code=403,
                content={
                    "error": {
                        "code": "invalid_host",
                        "message": "Untrusted Host header rejected.",
                    }
                },
            )

        if self.settings.lan_mode and request.url.path.startswith("/api"):
            supplied = (
                request.headers.get("x-passcode")
                or request.query_params.get("passcode")
                or ""
            )
            if not hmac.compare_digest(supplied, self.settings.lan_passcode):
                return JSONResponse(
                    status_code=401,
                    content={
                        "error": {
                            "code": "unauthorized",
                            "message": "Valid LAN passcode required.",
                        }
                    },
                )

        return await call_next(request)

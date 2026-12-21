"""Runtime configuration schema and environment validation."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class AppSettings:
    host: str
    port: int
    data_dir: Path
    lan_mode: bool
    lan_passcode: str
    asr_model: str
    asr_batch_size: int
    offline: bool
    allow_test_hosts: bool

    @property
    def db_path(self) -> Path:
        return self.data_dir / "app.db"

    @property
    def media_dir(self) -> Path:
        return self.data_dir / "media"

    @property
    def heartbeat_path(self) -> Path:
        return self.data_dir / "worker.heartbeat"


LAN_BIND_ALL = "0.0.0.0"  # noqa: S104 - explicit opt-in guarded by non-empty LAN_PASSCODE


def load_settings(*, allow_test_hosts: bool = False) -> AppSettings:
    """Load and validate runtime settings from environment variables."""
    lan_mode = os.environ.get("LAN_MODE", "0").strip().lower() in ("1", "true", "yes")
    lan_passcode = os.environ.get("LAN_PASSCODE", "").strip()
    if lan_mode and not lan_passcode:
        raise ValueError("LAN_MODE=1 requires a non-empty LAN_PASSCODE.")

    host = os.environ.get("APP_HOST", LAN_BIND_ALL if lan_mode else "127.0.0.1").strip()
    if not lan_mode and host not in ("127.0.0.1", "localhost", "::1"):
        raise ValueError("Non-loopback APP_HOST requires LAN_MODE=1 and LAN_PASSCODE.")

    return AppSettings(
        host=host,
        port=int(os.environ.get("APP_PORT", "8000")),
        data_dir=Path(os.environ.get("DATA_DIR", "data")).resolve(),
        lan_mode=lan_mode,
        lan_passcode=lan_passcode,
        asr_model=os.environ.get("ASR_MODEL", "large-v3").strip(),
        asr_batch_size=int(os.environ.get("ASR_BATCH_SIZE", "4")),
        offline=os.environ.get("HF_HUB_OFFLINE", "1").strip() == "1",
        allow_test_hosts=allow_test_hosts,
    )

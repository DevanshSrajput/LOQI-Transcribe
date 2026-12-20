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



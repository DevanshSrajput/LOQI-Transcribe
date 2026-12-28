# Scripts (`scripts/`)

Utility and verification scripts for repository readiness and operations.

## Available Scripts

| Script | Purpose | Safety / Dependencies |
|---|---|---|
| [audit-env.ps1](./audit-env.ps1) | Read-only host & repository readiness check (Python, SQLite, Node, `uv`, `ffmpeg`, `git`, GPU VRAM, `rtk` presence, core foundation files). | Read-only; zero external dependencies; safe to run anytime. |

## Pending Stack Scripts (Do Not Create Until Approved)
- Local startup script (API + worker + frontend) -> Phase 5.
- Pre-commit / local CI runner (`check.ps1`) -> Post `ADR-002` & `ADR-007`.
- Model download & offline cache check -> Phase 0 (with user Hugging Face token).

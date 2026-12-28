# MEMORIES.md — Persistent Project Knowledge Repository

> **Purpose:** Single source of truth for project context, verified environment facts, requirements, discoveries, assumptions, and pending decisions.
> **Rule:** Strictly separate **Verified Facts**, **Assumptions**, and **Pending Decisions**. Update whenever discoveries or decisions occur.

Last Updated: `2026-12-29`

---

## 1. Project Objectives & Context (Verified from `Initial Docs/`)

- **Project Name:** Transcriber (Hindi, English, and Hinglish local-first transcriber)
- **Problem Statement ([PRD.md](./Initial%20Docs/PRD.md)):** Transcribe recorded meetings, interviews, and calls with intra-sentence Hindi–English code-switching, attributing *who* spoke, *when*, and *what*, keeping English words spelled in Latin script while running locally at zero runtime cost.
- **Primary User:** Single user on their own PC; optional LAN sharing for a small team is a future/config switch, not a v1 priority.
- **Core Constraints ([PRD.md](./Initial%20Docs/PRD.md)):**
  - Zero running cost; audio must never leave the machine.
  - Internet allowed only once during setup to download models and accept Hugging Face terms (e.g., `pyannote` community-1).
  - Target hardware: **NVIDIA RTX 3050 (6 GB VRAM)** laptop GPU.
  - Status of `Initial Docs/`: Draft 1 dated `2026-12-29`, no fixed deadline.

---

## 2. Requirements Summary (Verified from `Initial Docs/PRD.md`)

### In-Scope for v1 (`F1`–`F10`)
- `F1`: Upload recorded audio/video (`mp3`, `wav`, `m4a`, `ogg`, `opus`, `flac`, `mp4`, `webm`), up to 2 hours (TRD specifies <= 2 GB).
- `F2`: Language mode selection (`Auto`, `Hindi`, `English`, `Hinglish`) and optional speaker count/min-max bounds.
- `F3`: Stage-by-stage job progress visibility, cancellation, and retry.
- `F4`: Transcript split into timestamped lines (`start_ms`, `end_ms`, `speaker`).
- `F5`: Mixed script default (Hindi in Devanagari, English in Latin) with a read-only Romanization toggle.
- `F6`: Click line timestamp to play audio; active line highlights and auto-scrolls during playback.
- `F7`: Inline line text editing with optimistic concurrency (`revision` in `Backend_Schema.md`).
- `F8`: Rename speaker, reassign single line speaker, and merge two speakers.
- `F9`: Export to `TXT`, `SRT`, `JSON`, or `Markdown` in the active script (`mixed` or `roman`).
- `F10`: List past recordings and permanently delete recordings including media files.

### Explicit Out-of-Scope for v1
- Live captions, LLM summaries, action items, cross-recording search, voice identification across recordings, mid-line splitting, translation, mobile app, cloud hosting, and user accounts.

### Measurable Quality Targets (Initial Goals — Pending Benchmark Calibration)
- Word Error Rate (English): `<= 10%`
- Word Error Rate (Hindi & Hinglish): `<= 20%`
- Diarization Error Rate (DER): `<= 15%` (TRD specifies `0.25 s` collar, overlap included)
- Line start times: `90%` within `0.5 s` of hand-marked reference
- Processing speed: `<= 20 minutes` for 1 hour of audio on RTX 3050 (6 GB)

---

## 3. Verified Environment & Repository Facts (Audited `2026-12-29`)

### Repository State
- Working directory: `c:\Personal Projects\Transcriber`
- Version control: **Not initialized** (user owns Git manually per `ADR-007`; remote: `https://github.com/DevanshSrajput/LOQI-Transcribe.git`).
- License: **MIT** (`LICENSE` at repo root).
- User-supplied audio (`audio/`): 7 recordings added for Phase 0 testing & transcription (`2.aac`, `3rd.mp3`, `4.aac`, `5.mp3`, `6.mp3`, `7.aac`, `8.mp3`; total ~77 min).
- Pre-existing content: Only `Initial Docs/` containing 6 Markdown files (`PRD.md`, `TRD.md`, `App_Flow.md`, `UI_UX_Flow.md`, `Backend_Schema.md`, `Implementation_Flow.md`).
- Application code: **None** (greenfield).

### Host System & CLI Tools (Verified via command execution)
- **OS:** Windows
- **GPU:** `NVIDIA GeForce RTX 3050 6GB Laptop GPU` (`6144 MiB` VRAM, driver `621.47`) — matches PRD/TRD hardware target.
- **Python:** `3.14.7` (`sqlite3` built-in version `3.50.4`, exceeding `3.35` minimum for `UPDATE ... RETURNING`).
- **Package Manager (Python):** `uv 0.12.3`
- **Node.js / npm:** `v24.22.3` / `npm 12.0.2`
- **Media Processing:** `ffmpeg 9.1-full_build-www.gyan.dev` and `ffprobe` available via WinGet Links.
- **VCS CLI:** `git 2.56.1.windows.2`, `gh 2.106.1`.
- **Unavailable / Not Installed:** `rtk` (Rust Token Killer) is **not installed** in `PATH` or user directories; `rg` (ripgrep) is **not in `PATH`**.


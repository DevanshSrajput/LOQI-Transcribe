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

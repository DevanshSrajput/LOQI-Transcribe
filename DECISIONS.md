# DECISIONS.md — Technical Decision Records (TDR / ADR)

> **Purpose:** Immutable, chronological log of architectural, tooling, security, infrastructure, and process decisions for the **Transcriber** project.
> **Rule:** Never invent or silently alter decisions. Unresolved choices—including candidate stack proposals from `Initial Docs/`—must remain `Proposed` or `Pending` until explicitly verified and accepted.

---

## Decision Index

| ID | Title | Status | Date |
|---|---|---|---|
| [ADR-001](#adr-001) | Greenfield Engineering Foundation & SOLID OS Governance | **Accepted** | 2026-12-29 |
| [ADR-002](#adr-002) | Candidate Application Stack (FastAPI + SQLite + React/Vite + ML Pipeline) | **Approved for Phase 0/1 (Pending GPU/Benchmark Gate)** | 2026-12-29 |
| [ADR-003](#adr-003) | Python Runtime Pinning (`3.11` via `uv`) & CUDA Toolchain | **Accepted** | 2026-12-29 |
| [ADR-004](#adr-004) | Speech-to-Text (ASR) Model Selection (`large-v3` Provisional Default) | **Provisional (Configurable; Pending Hinglish Clips)** | 2026-12-29 |
| [ADR-005](#adr-005) | Speaker Diarization VRAM Strategy on RTX 3050 6 GB | **Accepted (Phase 0 Verified)** | 2026-12-29 |
| [ADR-006](#adr-006) | Devanagari-to-Roman Transliteration Engine | **Accepted (Deterministic v1 + Adapter)** | 2026-12-29 |
| [ADR-007](#adr-007) | Git Ownership, MIT License & CI/CD Platform | **Partially Accepted (User Owns Git; MIT Accepted)** | 2026-12-29 |
| [ADR-008](#adr-008) | Developer Productivity Tooling (`rtk`, Workspace Hooks) | **Deferred / Pending** | 2026-12-29 |

---

## ADR-001
- **Decision ID:** `ADR-001`
- **Date:** `2026-12-29`
- **Status:** `Accepted`
- **Context:** The repository starts as a greenfield workspace containing only Draft 1 planning docs in `Initial Docs/`. No application code or finalized stack exists yet.
- **Problem Statement:** How should the repository be structured and governed so multi-agent development can proceed safely, consistently, and without premature stack lock-in?
- **Options Considered:**
  1. Start coding immediately from `Initial Docs/` without formal standards or agent boundaries.
  2. Establish a technology-agnostic engineering constitution (`AGENTS.md`), knowledge base (`MEMORIES.md`), ADR log (`DECISIONS.md`), workflows (`WORKFLOWS.md`), SOLID OS (`standards/`), agent charters (`agents/` + `.agents/`), and curated references (`references/`) before writing application code.
- **Selected Approach:** Option 2 — Establish the complete greenfield engineering environment and SOLID OS governance first, mapping the five specialized agents to Antigravity's native rules/skills/subagent capabilities.
- **Reasoning:** Prevents architectural drift, protects `Initial Docs/` from unverified assumptions, enforces WCAG 2.2 AA and local-first security from day one, and avoids installing premature dependencies before Phase 0 hardware validation.
- **Consequences:** All future Phase 0–5 work must adhere to `AGENTS.md`, log technical choices here, and pass independent verification by the Testing & Quality Engineer role.

---

## ADR-002
- **Decision ID:** `ADR-002`
- **Date:** `2026-12-29`
- **Status:** `Approved for Phase 0/1 (Pending GPU/Benchmark Gate)`
- **Context:** `Initial Docs/TRD.md` and `Backend_Schema.md` propose a concrete stack: Python + FastAPI + Uvicorn + SQLite (WAL) + child-process GPU worker on the backend; React + TypeScript + Vite + Tailwind CSS + `wavesurfer.js` on the frontend; `ffmpeg`/`ffprobe` for audio; `faster-whisper`, `pyannote.audio 4`, and `IndicXlit` for ML processing.
- **Problem Statement:** Should the project adopt this candidate stack under strict phased gating?
- **Options Considered:**
  1. Lock in and scaffold FastAPI/React/ML dependencies immediately without GPU proof.
  2. Approve the `TRD.md` candidate stack while enforcing strict Phase 0 (RTX 3050 6 GB proof) and Phase 1 (5-model benchmark) gates before building Phase 2–4.
- **Selected Approach:** Option 2 — User confirmed approving the `TRD.md` candidate stack under strict phased gating (`2026-12-29`).
- **Reasoning:** Validates GPU memory/speed and Hinglish WER before committing UI/backend effort while keeping the target architecture clear.
- **Consequences:** Phase 0 installs ML/CUDA packages first; backend and frontend scaffolding wait until Phase 0/1 pass.

---

## ADR-003
- **Decision ID:** `ADR-003`
- **Date:** `2026-12-29`
- **Status:** `Accepted`
- **Context:** `TRD.md` targets Python `3.11`, while the host has global Python `3.14.7` and `uv 0.12.3` installed.
- **Problem Statement:** Which Python version should be pinned for the isolated project virtual environment?
- **Options Considered:**
  1. Use host Python `3.14.7`.
  2. Provision Python `3.11` via `uv` in a local `.venv`.
  3. Use Python `3.12` via `uv`.
- **Selected Approach:** Option 2 — Pin Python `3.11` via `uv` inside `.venv` (`2026-12-29`).
- **Reasoning:** Maximizes prebuilt wheel compatibility for PyTorch CUDA, CTranslate2/`faster-whisper`, `pyannote.audio 4`, and `IndicXlit`/`fairseq`.
- **Consequences:** Project `pyproject.toml` pins `>=3.11,<3.12` and all scripts invoke `.venv` Python via `uv`.

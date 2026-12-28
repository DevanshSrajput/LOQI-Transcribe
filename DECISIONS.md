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


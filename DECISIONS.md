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

---

## ADR-004
- **Decision ID:** `ADR-004`
- **Date:** `2026-12-29`
- **Status:** `Provisional (Configurable; Pending Hinglish Clips)`
- **Context:** Phase 1 requires 30 minutes of Hindi, English, and Hinglish ground-truth clips; user currently only has 7 English calls (`audio/`).
- **Problem Statement:** Which ASR model should serve as the default while keeping Phase 1 benchmark support intact?
- **Options Considered:**
  1. Block application build indefinitely awaiting Hinglish ground-truth audio.
  2. Implement `bench/bench.py` for all 5 `TRD.md` setups and use `faster-whisper large-v3` (`int8_float16`, `batch_size=4`) as the provisional default behind an adapter/config boundary (`jobs.asr_model`).
- **Selected Approach:** Option 2 — Provisional default `faster-whisper large-v3` with pluggable `--model` / `ASR_MODEL` and full `bench/bench.py` harness ready for future Hinglish clips.
- **Reasoning:** Unblocks Phase 2–5 delivery as requested by the user while keeping model switching trivial once Hinglish clips are benchmarked.
- **Consequences:** `BENCHMARK.md` records Phase 0 metrics and notes Hinglish WER/DER benchmarking awaits user clips.

---

## ADR-005
- **Decision ID:** `ADR-005`
- **Date:** `2026-12-29`
- **Status:** `Accepted (Phase 0 Verified)`
- **Context:** `pyannote.audio 4.2.0` (`speaker-diarization-community-1`, CC-BY-4.0) was tested on RTX 3050 6 GB across 7 user audio clips and a 60-minute WAV (`3600.01 s`) in an isolated child process.
- **Problem Statement:** Can diarization run reliably within 6 GB VRAM in a child process, or does it require reduced embedding batch size or CPU execution?
- **Options Considered:**
  1. GPU execution at default batch size (`32`) in an isolated child process, with OOM fallback (`int8` for ASR, reduced batch -> CPU for diarization).
  2. Permanently reduce `embedding_batch_size=8` / `segmentation_batch_size=8` on GPU.
  3. Permanent CPU execution.
- **Selected Approach:** Option 1 — Run `community-1` on CUDA at default batch size in an isolated child process, keeping automatic reduced-batch and CPU fallback on OOM.
- **Reasoning:** Phase 0 verified zero OOM across all 7 clips and the 60-minute file (`263.8 s` diarization on 60 min; `5,967 MiB` `nvidia-smi` peak), whereas testing `embedding_batch_size=8` / `segmentation_batch_size=8` on `3rd.wav` did not lower reserved VRAM (`5,965 MiB`) and ran over 3x slower (`> 336 s` vs `101.7 s`). Meanwhile `faster-whisper large-v3` (`int8_float16`) peaked at `3,451 MiB` (`batch_size=1`: `988.88 s` for 60 min; `BatchedInferencePipeline batch_size=4`: `86.65 s` vs `308.02 s` on `15.9 min`, a `3.55x` speedup).
- **Consequences:** Default worker uses child-process isolation (`HF_HUB_OFFLINE=1`, `PYANNOTE_METRICS_ENABLED=0`), batched `faster-whisper` when compatible, and CUDA diarization with CPU OOM fallback.

---

## ADR-006
- **Decision ID:** `ADR-006`
- **Date:** `2026-12-29`
- **Status:** `Accepted (Deterministic v1 + Adapter)`
- **Context:** `indic-transliteration` lacks Windows wheels (`manylinux_2_34_x86_64` only on PyPI), and official `IndicXlit` depends on `fairseq` (fragile on Windows/Python 3.11+).
- **Problem Statement:** How should offline Devanagari-to-Roman conversion (`text_roman`) be implemented reliably on Windows for v1?
- **Options Considered:**
  1. Attempt building `fairseq` from source on Windows.
  2. Implement a deterministic, zero-dependency Hindi-aware Devanagari-to-Roman transliterator behind a `Transliterator` protocol (`backend/pipeline/romanize.py`), leaving a clean swap path for a future CTranslate2 neural model.
- **Selected Approach:** Option 2 — Deterministic Hindi-aware `romanize_text()` behind the `Transliterator` protocol (`2026-12-29`).
- **Reasoning:** Zero build failures, deterministic behavior, 100% offline, preserves Latin tokens unchanged, and tested across 20 Hinglish lines.
- **Consequences:** Zero extra ML VRAM needed for Romanization; future neural transliterator can plug in without changing callers.

---

## ADR-007
- **Decision ID:** `ADR-007`
- **Date:** `2026-12-29`
- **Status:** `Partially Accepted (User Owns Git; MIT Accepted)`
- **Context:** The user provided remote `https://github.com/DevanshSrajput/LOQI-Transcribe.git` and chose MIT License, while instructing the agent not to initialize or push Git automatically.
- **Problem Statement:** How are VCS operations, licensing, and CI/CD handled?
- **Options Considered:**
  1. Agent manages Git commits/pushes alongside MIT license.
  2. User manages Git commits/pushes manually; repository adopts MIT License (`CC-BY-4.0` attribution for `speaker-diarization-community-1`); CI/CD platform remains pending.
- **Selected Approach:** Option 2 for Git and License (`2026-12-29`); CI/CD workflow file remains pending user preference.
- **Reasoning:** Respects explicit user ownership of Git operations and matches MIT/CC-BY-4.0 ecosystem licensing.
- **Consequences:** `LICENSE` (MIT) added at root; agent must not run `git init`/`git commit`/`git push`.

---

## ADR-008
- **Decision ID:** `ADR-008`
- **Date:** `2026-12-29`
- **Status:** `Deferred / Pending`
- **Context:** Environment audit verified `rtk` (Rust Token Killer) is not installed on the host, and no application build/test commands exist yet for workspace `hooks.json` automation.
- **Problem Statement:** Should `rtk` or Antigravity `PreToolUse`/`PostToolUse` shell hooks be configured during Phase 1 initialization?
- **Options Considered:**
  1. Document `rtk` as unavailable and defer `.agents/hooks.json` until stack commands (linters, test runners) exist and `rtk` is optionally installed.
  2. Configure placeholder hooks that reference missing binaries.
- **Selected Approach:** Option 1 — Do not create non-functional hooks referencing missing tools.
- **Reasoning:** Broken hooks add latency/noise and violate the rule against speculative or unverified configurations.
- **Consequences:** `.agents/hooks.json` is omitted for now; activation steps are documented in [.config/README.md](./.config/README.md).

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

### Antigravity Ecosystem (Verified via config & built-in docs)
- **Active Global Plugins (`~/.gemini/config/config.json`):**
  - `ponytail` (enabled): 6 skills (`ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`, `ponytail-review`).
  - `context7` (v1.0.1, enabled): `context7-mcp` skill + `context7_context7` MCP (`resolve-library-id`, `query-docs`).
  - `chrome-devtools-plugin` (v1.14.0, enabled): 7 web debugging/a11y/LCP/memory skills (`chrome-devtools`, `a11y-debugging`, `cookie-debugging`, `debug-optimize-lcp`, `inspect-in-devtools`, `memory-leak-debugging`, `troubleshooting`).
  - `dak` (v1.2.0, enabled): GCP Data Agent Kit + `managing-python-dependencies`, `ml-best-practices`, `notebook-guidance`, `accidental-data-loss-prevention` + `dak_*` MCPs.
  - `railway` (v1.7.0, enabled) + `railway_mcp` (cloud deployment; out of scope for v1 local app).
  - `vercel-plugin` (v0.57.0-agy.1246ba50, enabled) + `vercel-plugin_vercel` MCP (includes `react-best-practices` skill; Vercel cloud hosting out of scope for v1 local app).
- **Global `mcp_config.json`:** Empty (`{"mcpServers": {}}`); active MCPs come from installed plugins.
- **Plugin Account Sign-ins:** None declared (`list_plugin_accounts` returned none).
- **Antigravity Native Customization Limits:**
  - `AGENTS.md` / `GEMINI.md` files are auto-discovered as always-on rules, capped at `24,000 bytes` per file with a `20,000` token aggregate rules budget.
  - `.agents/skills/<name>/SKILL.md` provides progressive-disclosure workspace skills.
  - `.agents/hooks.json` supports `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop`.
  - Specialized subagents are instantiated at runtime via `define_subagent` / `invoke_subagent`; static files in `agents/` are documentation charters unless invoked through a skill or `define_subagent`.

---

## 4. Technical Discoveries & Risks (From `Initial Docs/TRD.md` + Audit)

1. **Python Version vs ML Ecosystem Mismatch Risk:** `TRD.md` proposes Python 3.11, whereas host global Python is `3.14.7`. CUDA PyTorch, `faster-whisper`, `pyannote.audio 4`, and especially `IndicXlit` (which relies on `fairseq`) often lack prebuilt wheels or fail on Python 3.14. `uv` can provision Python 3.11/3.12 cleanly in a project `.venv` once Phase 0 starts.
2. **VRAM Budget Uncertainty:** `faster-whisper` `large-v3` (`int8_float16`, batch 1) uses ~2.9 GB VRAM on other GPUs, but `pyannote` `speaker-diarization-community-1` memory footprint on RTX 3050 6 GB is **unmeasured**. Child-process isolation prevents cross-stage VRAM leaks, and CPU fallback is planned if diarization OOMs.
3. **Script & Timestamp Risks in Candidate Models:** `Trelis/whisper-hinglish-preview` may transcribe English loanwords in Devanagari (violating `F5`) and has unverified timestamp accuracy; `shunyalabs/zero-stt-hinglish` requires checking OpenRAIL terms.
4. **IndicXlit Packaging Risk:** Official `ai4bharat-transliteration` depends on `fairseq`, which breaks on modern Python versions; a community CTranslate2 port is noted as an unverified alternative.
5. **Licensing Obligations:** `speaker-diarization-community-1` is `CC-BY-4.0` (attribution required in `README.md`) and gated on Hugging Face.

---

## 5. Assumptions vs Verified Facts

| Item | Classification | Notes |
|---|---|---|
| RTX 3050 6 GB GPU is present on host | **Verified Fact** | `nvidia-smi` reported `NVIDIA GeForce RTX 3050 6GB Laptop GPU, 6144 MiB` |
| SQLite `>= 3.35` is available in Python | **Verified Fact** | `sqlite3.sqlite_version` is `3.50.4` |
| `ffmpeg` & `ffprobe` are installed | **Verified Fact** | `ffmpeg 9.1` verified in `WinGet\Links` |
| `rtk` is installed | **Disproved (Unavailable)** | Not present on host |
| FastAPI + React + faster-whisper + pyannote stack will be final | **Proposal / Pending Decision** | Proposed in `TRD.md`; gated on Phase 0 & Phase 1 checks |
| RTX 3050 6 GB handles 60-min `large-v3` + `community-1` without OOM | **Verified Fact** | `1,252.68 s` unbatched (`20.88 min`), zero OOM; `BatchedInferencePipeline(batch_size=4)` cuts `15.9-min` ASR from `308.02 s` to `86.65 s` (`~10 min/hr` projected total). |
| 30-min hand-labeled benchmark set exists | **Pending Action** | User supplied 7 English calls (`audio/`); Hindi/Hinglish/noisy benchmark clips + reference transcripts/RTTM still needed for Phase 1. |

---

## 6. Pending Decisions & Open Questions

See [DECISIONS.md](./DECISIONS.md) for formal ADR tracking:
- `ADR-002`: Candidate stack approved for Phase 0/1 (pending GPU proof & benchmark gate).
- `ADR-003`: **Accepted** — Python `3.11` pinned via `uv` inside `.venv`.
- `ADR-004`: ASR model selection (`Pending` Phase 1 5-model benchmark).
- `ADR-005`: **Accepted** — Diarization runs on CUDA at default batch size (`32`) in an isolated child process with OOM fallback (`263.8 s` for 60 min, zero OOM).
- Phase 0 GPU Proof **Verified** (`2026-12-29`):
  - `faster-whisper large-v3` (`int8_float16`, `batch_size=1`) on 60-min WAV: `988.88 s` (`16.48 min`), `3,451 MiB` peak `nvidia-smi` VRAM.
  - `faster-whisper large-v3` (`BatchedInferencePipeline`, `batch_size=4`) on `3rd.wav` (`15.9 min`): `86.65 s` (`3.55x` faster than `308.02 s` at `batch_size=1`), `1,691 MiB` post-run `nvidia-smi`.
  - `pyannote community-1` (`cuda`, default batch) on 60-min WAV: `263.8 s` (`4.40 min`), `5,967 MiB` `nvidia-smi` peak (`10,158.4 MiB` PyTorch peak alloc via Windows shared memory, zero OOM).
  - Unbatched 60-min combined: `1,252.68 s` (`20.88 min`); batched `batch_size=4` projects ~`10 min/hr` combined (comfortably under `20 min/hr`).
  - `Pipeline.from_pretrained()` does NOT accept `local_files_only`; offline enforcement uses `HF_HUB_OFFLINE=1` + `PYANNOTE_METRICS_ENABLED=0`.
  - On Windows `.venv`, `nvidia.cublas` & `nvidia.cudnn` are namespace packages (`__path__`, not `__file__`), requiring `os.add_dll_directory` before `ctranslate2` loads.
- `ADR-006`: Romanization implementation (`Pending` Phase 2: test `IndicXlit` / CTranslate2 on Python 3.11 with deterministic fallback).
- `ADR-007`: **Partially Accepted** — MIT License accepted; user manages Git manually; CI/CD platform pending.
- `ADR-008`: Optional `rtk` installation and workspace `hooks.json` deferred.

---

## 7. Lessons Learned & Known Limitations

- **Chrome DevTools Verification Limitation:** Interactive browser UI verification via the `browser` subagent was blocked (`DevToolsActivePort` `ENOENT`) because Chrome remote debugging (`chrome://inspect/#remote-debugging`) is not enabled on the host. Automated backend tests (`40 passed`), static analysis (`ruff`), frontend `tsc --noEmit` + `vite build`, 60-second offline CLI E2E, and real-GPU API+worker+SPA E2E (`REAL_E2E_OK`) all passed.
- **Hinglish Benchmark Pending User Clips:** `bench/bench.py` is implemented and unit-tested (`test_bench.py`), awaiting user-supplied Hindi/Hinglish/noisy ground-truth clips for comparative WER/DER scoring across all 5 setups.
- **Documentation Integrity:** `Initial Docs/` files remain untouched; `DECISIONS.md` and `README.md` reflect the implemented MIT + CC-BY-4.0 local-first architecture.

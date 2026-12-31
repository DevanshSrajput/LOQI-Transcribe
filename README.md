<p align="center">
  <img src="./docs/assets/logo.svg" alt="LOQI Transcribe Logo" width="72" height="72" />
</p>

<p align="center">
  <img src="./docs/assets/banner.svg" alt="LOQI-Transcribe — Local-first Hindi, English and Hinglish Transcriber" width="100%" />
</p>

**LOQI-Transcribe** turns recorded Hindi, English, and Hinglish meetings, calls, and interviews into speaker-labeled, timestamped transcripts right on your own PC—with **zero cloud calls** and **zero running cost**.

---

## Why LOQI-Transcribe?

- **Private & Offline by Design:** Audio never leaves your machine (`HF_HUB_OFFLINE=1` after initial model download, telemetry disabled).
- **Mixed-Script + Roman Toggle:** Keeps Hindi in Devanagari and English in Latin by default, with a one-click read-only **Roman** view.
- **Custom Speaker Names & Presets:** Assign names at upload (`SalesPerson, Customer`) or rename/swap all speakers in one click after transcription—plus CLI `rename` support for existing transcripts.
- **Audio-Synced Editor:** Click any timestamp to jump in `wavesurfer.js`, edit lines safely with optimistic locking, reassign or merge speakers, and navigate via keyboard (`Space`, arrows, `Enter`).
- **Four Export Formats:** Download `TXT`, `SRT`, `JSON` (preserving original word timestamps), or `Markdown` in either script.
- **Fits 6 GB VRAM:** Runs ASR and diarization in isolated child processes so GPU memory is cleanly released between stages.

---

## How It Works

<p align="center">
  <img src="./docs/assets/architecture.svg" alt="LOQI-Transcribe Architecture Diagram" width="100%" />
</p>

---

## Quick Start

### Prerequisites
- **Python 3.11** (installed automatically by [`uv`](https://docs.astral.sh/uv/))
- **Node.js 20+** and **npm**
- **FFmpeg & FFprobe** available in `PATH`
- **NVIDIA GPU** (verified on **RTX 3050 6 GB** with CUDA 12.6 wheels)
- Accept model conditions once on Hugging Face for [`pyannote/speaker-diarization-community-1`](https://huggingface.co/pyannote/speaker-diarization-community-1)

### First-Time Setup

1. **Install Python environment & CUDA/ML dependencies:**
   ```powershell
   uv sync
   ```
2. **Build the offline-ready frontend** (bundles `Noto Sans Devanagari` locally):
   ```powershell
   cd frontend
   npm ci
   npm run build
   cd ..
   ```
3. **Download & cache models once while online** (skip if `~/.cache/huggingface/token` is already configured, or copy `.config/env.example` to `.env` and add `HF_TOKEN`):
   ```powershell
   .\.venv\Scripts\python.exe scripts\setup_models.py
   ```

---

## How to Run

### Option 1: Windows Desktop Launcher (`.exe`, Recommended)

Double-click **`LOQI-Transcribe.exe`** (or its Desktop shortcut **`LOQI-Transcribe`**). It starts the worker and server silently in the system tray, opens **http://127.0.0.1:8000** automatically, writes logs to `data\logs\`, and cleans up all child processes when you click **Quit LOQI Transcribe** in the tray menu.

To build or refresh the launcher and Desktop shortcut at any time (uses Windows' built-in `.NET` compiler—no extra tools required):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-exe.ps1 -CreateDesktopShortcut
```

### Option 2: Single Command (PowerShell)

Launch the API, built web UI, and background worker together:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Then open **http://127.0.0.1:8000** in your browser:
1. Click **Upload** (or drag and drop any audio/video file onto the page).
2. Choose language (`Auto`, `Hindi`, `English`, `Hinglish`), optional speaker bounds, and optional speaker names/presets (e.g. `SalesPerson, Customer`), then click **Start**.
3. Wait for progress to finish, then click **Rename Speakers**, edit lines inline, toggle **Mixed / Roman**, play audio, or **Export** (`TXT`, `SRT`, `JSON`, `Markdown`).

### Option 3: Development Mode (Hot Reload)

Run the worker, FastAPI server, and Vite frontend in three separate terminals:

```powershell
# Terminal 1 — Background Worker
.\.venv\Scripts\python.exe -m backend.worker

# Terminal 2 — FastAPI Backend (127.0.0.1:8000)
.\.venv\Scripts\python.exe -m uvicorn backend.app.api:create_default_app --factory --host 127.0.0.1 --port 8000 --reload

# Terminal 3 — Vite Dev Server (http://127.0.0.1:5173, proxies /api -> :8000)
cd frontend; npm run dev
```

### Option 4: Command Line (No Web UI)

Transcribe a recording directly from the terminal with optional speaker names:

```powershell
.\.venv\Scripts\python.exe -m backend.pipeline call.aac --out call.srt --language hinglish --speakers "SalesPerson,Customer"
```

Rename speakers in an already-generated `.json` or `.txt` transcript without re-running models:

```powershell
.\.venv\Scripts\python.exe -m backend.pipeline rename data\phase0\transcripts\2.json --out 2_renamed.txt --map "1=Customer,2=SalesPerson"
```

### Optional: LAN Mode (Trusted Local Network)

By default the app binds only to `127.0.0.1`. To share on a trusted Wi-Fi/LAN, set `LAN_MODE=1` and a non-empty `LAN_PASSCODE` before running `start.ps1`:

```powershell
$env:LAN_MODE = "1"
$env:LAN_PASSCODE = "your-passcode"
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

---

## Measured Hardware Baseline (RTX 3050 6 GB)

| Workload | ASR Time / VRAM | Diarization Time / VRAM | Total / Pace |
|---|---|---|---|
| **60-min stress clip** (`batch_size=1`, `int8_float16`) | `988.88 s` (`3,451 MiB`) | `263.80 s` (`5,967 MiB`) | `20.88 min` (zero OOM) |
| **15.9-min clip (`3rd.wav`)** (`BatchedInferencePipeline`, `batch_size=4`) | `86.65 s` (`3.55x` speedup) | `101.73 s` (`5,969 MiB`) | `~10 min/hr` projected |

See [BENCHMARK.md](./BENCHMARK.md) for the multi-model Hinglish benchmark harness ([bench/bench.py](./bench/bench.py)).

---

## Repository Structure

```text
├── backend/
│   ├── app/         # FastAPI routes, SQLite WAL & migrations, security, /health
│   ├── pipeline/    # prepare, asr, diarize, merge, romanize, speakers, export, CLI
│   ├── worker/      # background job runner & crash recovery
│   └── tests/       # unit + integration tests (44 passing)
├── frontend/        # React + TypeScript + Schibsted Grotesk + Noto Sans Devanagari + wavesurfer.js
├── bench/           # 5-model WER / DER / timing benchmark suite
├── scripts/         # setup_models.py, start.ps1, build-exe.ps1, launcher/, audit-env.ps1
├── docs/assets/     # LOQI-themed logo, banner & architecture SVGs
├── standards/       # SOLID OS, WCAG 2.2 AA, security & readiness gates
├── agents/          # Specialized agent charters & orchestration docs
└── Initial Docs/    # Preserved Draft 1 PRD, TRD, schema & flow docs
```

---

## Verification

```powershell
.\.venv\Scripts\python.exe -m ruff check backend bench scripts\setup_models.py scripts\launcher\make_icon.py
.\.venv\Scripts\python.exe -m pytest -v
cd frontend; npm run typecheck; npm run build; cd ..
```

---

## Licenses & Attributions

- **Application Code:** [MIT License](./LICENSE)
- **Speech-to-Text:** [`faster-whisper`](https://github.com/SYSTRAN/faster-whisper) & OpenAI Whisper weights (**MIT**)
- **Speaker Diarization:** [`pyannote/speaker-diarization-community-1`](https://huggingface.co/pyannote/speaker-diarization-community-1) (**CC-BY-4.0**) — credit **pyannote** when redistributing outputs or derivative distributions.

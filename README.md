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

### Option 1: Single Command (Recommended)

Launch the API, built web UI, and background worker together:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```


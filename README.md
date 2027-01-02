<p align="center">
  <img src="./docs/assets/logo.svg" alt="LOQI Transcribe Logo" width="72" height="72" />
</p>

<p align="center">
  <img src="./docs/assets/banner.svg" alt="LOQI-Transcribe — Local-first Hindi, English and Hinglish Transcriber" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/DevanshSrajput/LOQI-Transcribe/archive/refs/heads/main.zip"><strong>⬇ Download Code (ZIP)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/DevanshSrajput/LOQI-Transcribe"><strong>⭐ Star on GitHub</strong></a>
  &nbsp;·&nbsp;
  <a href="#easy-gpu-setup-for-beginners-windows"><strong>🚀 Beginner GPU Setup</strong></a>
</p>

**LOQI-Transcribe** turns recorded **Hindi, English, and Hinglish** meetings, calls, and interviews into speaker-labeled, timestamped transcripts right on your own computer — **100% private, zero cloud uploads, and free forever.**

> **Like this project?** Please [give it a ⭐ star on GitHub](https://github.com/DevanshSrajput/LOQI-Transcribe) — it really helps others discover free, local-first Hinglish transcription!

---

## Which Version Should You Use?

| | Browser Mode (Web App) | Local GPU Edition (This Repo) |
|---|---|---|
| **Setup needed** | None — open and upload | One-time ~10 minute setup on Windows |
| **Best for** | Quick clips on any laptop | Long calls, meetings & best accuracy |
| **Engine** | TinyASR (runs in browser tab) | Whisper `large-v3` + `pyannote` diarization |
| **Speaker labels** | Single transcript | Automatic multi-speaker split & rename |
| **Privacy** | Stays in your browser | Stays on your PC (works fully offline) |

---

## Easy GPU Setup for Beginners (Windows)

Don't worry if you've never used a terminal before — just follow these steps in order and copy-paste the commands into **PowerShell** (press the **Windows key**, type `PowerShell`, and press **Enter**).

### Step 1: Check if you have an NVIDIA GPU (optional, recommended)
- Press **Ctrl + Shift + Esc** to open **Task Manager** → click **Performance** → look for **GPU** labeled **NVIDIA** (verified on **RTX 3050 6 GB** or newer).
- No NVIDIA GPU? It can still run on CPU, or you can use the Browser Mode with zero setup.

### Step 2: Install 3 free helper apps (one-time)
Install these once on your computer (accept all default options):

1. **Node.js (LTS version):** [https://nodejs.org](https://nodejs.org) — click the big green **LTS** button and run the installer.
2. **FFmpeg** (reads audio/video files): open **PowerShell** and paste:
   ```powershell
   winget install Gyan.FFmpeg
   ```
3. **uv** (automatically installs Python and GPU libraries for you): in **PowerShell**, paste:
   ```powershell
   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
   ```
> **Tip:** After Step 2, **close and reopen PowerShell** so Windows detects the newly installed tools.

### Step 3: Download LOQI-Transcribe
- **Option A (Easiest — No Git needed):** Click **[Download Code (ZIP)](https://github.com/DevanshSrajput/LOQI-Transcribe/archive/refs/heads/main.zip)**, right-click the downloaded `.zip` file, and choose **Extract All...** (for example, to `C:\LOQI-Transcribe`).
- **Option B (If you have Git):**
  ```powershell
  git clone https://github.com/DevanshSrajput/LOQI-Transcribe.git
  cd LOQI-Transcribe
  ```

### Step 4: Get a free Hugging Face token (for Speaker Detection)
LOQI uses a free, open-source AI model (`pyannote`) to tell **Speaker 1** and **Speaker 2** apart. Hugging Face requires a one-time free account approval:

1. Create a free account at [huggingface.co](https://huggingface.co/join).
2. Open [`pyannote/speaker-diarization-community-1`](https://huggingface.co/pyannote/speaker-diarization-community-1) and click **Agree and access repository**.
3. Go to [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) → click **Create new token** → choose **Read** → copy the token (it starts with `hf_...`).

### Step 5: Open the project folder & run 3 short commands
Inside **PowerShell**, go to your extracted folder (adjust the path if you extracted it somewhere else):
```powershell
cd C:\LOQI-Transcribe
```

Now copy-paste these 3 commands one by one:

1. **Install Python + NVIDIA CUDA GPU libraries** (this downloads a few GB once):
   ```powershell
   uv sync
   ```
2. **Build the web interface:**
   ```powershell
   cd frontend; npm ci; npm run build; cd ..
   ```
3. **Download the AI models once (while online):**
   ```powershell
   $env:HF_TOKEN = "paste-your-hf_token-here"
   .\.venv\Scripts\python.exe scripts\setup_models.py
   ```
   *(Replace `paste-your-hf_token-here` with the `hf_...` token from Step 4. After this finishes, you never need internet again to transcribe!)*

### Step 6: Start Transcribing!
Double-click **`LOQI-Transcribe.exe`** inside the project folder.
- It opens silently in your system tray and launches **http://127.0.0.1:8000** in your browser.
- Upload any MP3, WAV, M4A, AAC, FLAC, or MP4 file → pick **Hinglish / Hindi / English / Auto** → click **Start**.
- When done, click to jump to any timestamp, toggle **Mixed (Devanagari) / Roman**, **Rename Speakers**, or export as **TXT, SRT, JSON, or Markdown**.
- To close it completely, right-click the tray icon and choose **Quit LOQI Transcribe**.

*(If Windows doesn't show the `.exe` or you prefer a command, run:)*
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

---

## Troubleshooting (Common Beginner Questions)

- **"uv is not recognized" or "ffmpeg is not recognized":** Close PowerShell completely, reopen it, and try again. If it still fails, restart Windows once.
- **Model download fails with `401 Unauthorized` or `403 Forbidden`:** Make sure you clicked **Agree and access repository** on the [`pyannote`](https://huggingface.co/pyannote/speaker-diarization-community-1) page **and** pasted a valid **Read** token into `$env:HF_TOKEN`.
- **My GPU isn't being used / it's running slowly:** Make sure your NVIDIA graphics drivers are up to date (via **GeForce Experience** or **NVIDIA App**). On the Dashboard, check the top status badge — it will say **`GPU Ready · Offline`** when CUDA is active.
- **Browser shows "Worker offline":** Make sure you launched `LOQI-Transcribe.exe` or `.\scripts\start.ps1`, and keep it running while transcribing.
- **Want a Desktop shortcut for the `.exe`?** Run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\build-exe.ps1 -CreateDesktopShortcut
  ```

---

## What Makes LOQI-Transcribe Special?

- **Private & Offline by Design:** Audio never leaves your machine (`HF_HUB_OFFLINE=1` after setup, telemetry disabled).
- **Mixed-Script + Roman Toggle:** Keeps Hindi in Devanagari and English in Latin by default, with a one-click read-only **Roman** view.
- **Custom Speaker Names & Presets:** Assign names at upload (`SalesPerson, Customer`) or rename/swap all speakers in one click after transcription.
- **Audio-Synced Editor:** Click any timestamp to jump in `wavesurfer.js`, edit lines safely, reassign or merge speakers, and navigate via keyboard (`Space`, arrows, `Enter`).
- **Four Export Formats:** Download `TXT`, `SRT`, `JSON` (preserving word timestamps), or `Markdown` in either script.
- **Fits 6 GB VRAM:** Runs ASR and diarization in isolated child processes so GPU memory is cleanly released between stages.

---

## How It Works

<p align="center">
  <img src="./docs/assets/architecture.svg" alt="LOQI-Transcribe Architecture Diagram" width="100%" />
</p>

---

## For Developers & Power Users

<details>
<summary><strong>Click to expand: Dev mode, CLI, LAN mode, Benchmarks & Tests</strong></summary>

### Development Mode (Hot Reload)
Run each process in its own terminal:
```powershell
# Terminal 1 — Background Worker
.\.venv\Scripts\python.exe -m backend.worker

# Terminal 2 — FastAPI Backend (127.0.0.1:8000)
.\.venv\Scripts\python.exe -m uvicorn backend.app.api:create_default_app --factory --host 127.0.0.1 --port 8000 --reload

# Terminal 3 — Vite Dev Server (http://127.0.0.1:5173, proxies /api -> :8000)
cd frontend; npm run dev
```

### Command Line (No Web UI)
```powershell
.\.venv\Scripts\python.exe -m backend.pipeline call.aac --out call.srt --language hinglish --speakers "SalesPerson,Customer"
.\.venv\Scripts\python.exe -m backend.pipeline rename data\phase0\transcripts\2.json --out 2_renamed.txt --map "1=Customer,2=SalesPerson"
```

### Optional LAN Mode (Trusted Wi-Fi)
```powershell
$env:LAN_MODE = "1"
$env:LAN_PASSCODE = "your-passcode"
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

### Measured Hardware Baseline (RTX 3050 6 GB)
| Workload | ASR Time / VRAM | Diarization Time / VRAM | Total / Pace |
|---|---|---|---|
| **60-min stress clip** (`batch_size=1`, `int8_float16`) | `988.88 s` (`3,451 MiB`) | `263.80 s` (`5,967 MiB`) | `20.88 min` (zero OOM) |
| **15.9-min clip (`3rd.wav`)** (`BatchedInferencePipeline`, `batch_size=4`) | `86.65 s` (`3.55x` speedup) | `101.73 s` (`5,969 MiB`) | `~10 min/hr` projected |

See [BENCHMARK.md](./BENCHMARK.md) for the multi-model Hinglish benchmark harness.

### Repository Structure
```text
├── backend/         # FastAPI routes, SQLite WAL, pipeline (asr/diarize/merge/export), worker & tests
├── frontend/        # React + TypeScript + GSAP + Schibsted Grotesk + Noto Sans Devanagari + wavesurfer.js
├── bench/           # 5-model WER / DER / timing benchmark suite
├── scripts/         # setup_models.py, start.ps1, build-exe.ps1, launcher/, audit-env.ps1
├── docs/assets/     # LOQI-themed logo, banner & architecture SVGs
└── standards/       # SOLID OS, WCAG 2.2 AA, security & readiness gates
```

### Verification
```powershell
.\.venv\Scripts\python.exe -m ruff check backend bench scripts\setup_models.py scripts\launcher\make_icon.py
.\.venv\Scripts\python.exe -m pytest -v
cd frontend; npm run typecheck; npm run build; cd ..
```

</details>

---

## Support the Project

If **LOQI-Transcribe** saved you time or money, please [⭐ star the repository on GitHub](https://github.com/DevanshSrajput/LOQI-Transcribe) and share it with anyone working with Hindi, English, or Hinglish audio!

---

## Licenses & Attributions

- **Application Code:** [MIT License](./LICENSE)
- **Speech-to-Text:** [`faster-whisper`](https://github.com/SYSTRAN/faster-whisper) & OpenAI Whisper weights (**MIT**)
- **Speaker Diarization:** [`pyannote/speaker-diarization-community-1`](https://huggingface.co/pyannote/speaker-diarization-community-1) (**CC-BY-4.0**) — credit **pyannote** when redistributing outputs or derivative distributions.

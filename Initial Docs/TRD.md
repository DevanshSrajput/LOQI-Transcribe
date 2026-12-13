# TRD: technical design

Companion to PRD.md. Tables and endpoints are in Backend_Schema.md.

## Architecture

```mermaid
flowchart LR
  UI[React app] -->|HTTP| API[FastAPI]
  API --> DB[(SQLite, WAL)]
  API --> FS[data/ folder]
  W[Worker process] -->|claims jobs| DB
  W --> FS
  W -->|one child process per stage| GPU[RTX 3050]
```

The API never loads a model. The worker takes one job at a time and runs each GPU stage in a child process, so VRAM is released when that process exits. This costs a model reload per job and removes a class of out-of-memory bugs.

## Stack

| Part | Choice |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind, wavesurfer.js |
| Backend | Python 3.11, FastAPI, Uvicorn |
| Database | SQLite through the standard `sqlite3` module |
| Queue | The `jobs` table. No Redis or Celery |
| Audio | ffmpeg and ffprobe |
| Speech to text | faster-whisper |
| Speakers | pyannote.audio 4 with `speaker-diarization-community-1` |
| Romanization | IndicXlit, Devanagari to Roman |

## Pipeline

1. **Prepare.** ffprobe checks duration. ffmpeg writes a 16 kHz mono WAV for the models and an AAC (.m4a) copy for playback.
2. **Transcribe.** faster-whisper, `compute_type="int8_float16"`, VAD filter on, `word_timestamps=True`, batch size 1 to start.
3. **Diarize.** community-1 on the same WAV, using its exclusive output (one speaker at a time). Pass min and max speakers if the user gave them.
4. **Merge.** Give each word the speaker whose turn overlaps it most. A word that overlaps nothing takes the nearest turn. Start a new line on speaker change, on a pause over 1 s, or after sentence punctuation once a line passes 15 s. Cap lines at 30 s.
5. **Romanize.** Convert Devanagari tokens to Roman and copy Latin tokens unchanged.
6. **Save.** Write speakers, lines and words in one transaction.

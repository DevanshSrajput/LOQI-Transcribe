# Implementation flow

No dates. Each phase ends in a check, and the next one starts when it passes.

```mermaid
flowchart LR
  P0[0 GPU proof] --> P1[1 Benchmark] --> P2[2 Pipeline CLI] --> P3[3 Backend] --> P4[4 Frontend] --> P5[5 Harden]
```

## Phase 0: prove it runs on the 3050

- [ ] Install CUDA libraries, ffmpeg, faster-whisper, pyannote.audio
- [ ] Accept community-1 terms on Hugging Face and create a token
- [ ] Transcribe a 10 minute file with large-v3 int8_float16, note time and peak VRAM
- [ ] Diarize the same file, note time and peak VRAM
- [ ] Run a 60 minute file through both

Exit: both finish without running out of memory, and the hour takes under 20 minutes combined. If not, try turbo or CPU diarization before writing anything else.

## Phase 1: test set and model benchmark

- [ ] Collect 30 minutes of clips: Hindi, English, Hinglish, one noisy
- [ ] Write reference transcripts in mixed script, with speaker turns as RTTM
- [ ] Mark 50 line start times by hand
- [ ] Write `bench.py` to report word error rate (as written and romanized), DER, timing error and speed
- [ ] Run the five setups from TRD.md

Exit: one model picked, numbers saved in `BENCHMARK.md`, targets revised once if needed. Hand-correcting takes longer than it sounds, so start by correcting model output instead of typing from scratch, then listen through once without looking to catch words the model dropped.

## Phase 2: pipeline as a command

- [ ] `python -m transcriber input.m4a --out out.json`
- [ ] Stages in child processes
- [ ] Merge logic with unit tests
- [ ] Romanization, with tests on 20 Hinglish lines
- [ ] TXT, SRT, JSON, Markdown exporters

Exit: one command gives a correct-looking transcript with speakers. This is already useful on its own.

## Phase 3: backend

- [ ] Apply `schema.sql`
- [ ] Upload, list, detail, delete, audio with range requests
- [ ] Worker: claim, stage progress, cancel, retry, restart recovery
- [ ] Edit and speaker endpoints, export
- [ ] API tests with a fake pipeline

Exit: whole flow works through `curl`, and killing the worker mid-job recovers.

## Phase 4: frontend

- [ ] Library and upload
- [ ] Progress view (poll every 2 s)
- [ ] Editor with player and line highlight
- [ ] Editing, rename, move, merge
- [ ] Script toggle, export, keyboard keys
- [ ] Render only visible lines if a 1 hour transcript feels slow

Exit: I upload a real meeting and fix it without touching a terminal or a text editor.

## Phase 5: harden

- [ ] Walk every row of the failure table in TRD.md
- [ ] Localhost binding, Host check, file limits
- [ ] One start script for API, worker and built frontend
- [ ] README with setup, licences and measured numbers

Exit: fresh clone to first transcript by following the README only.

## Repo layout

```
transcriber/
  backend/
    app/        api, db, schema.sql
    worker/     loop and stages
    pipeline/   prepare, asr, diarize, merge, romanize, export
    tests/
  frontend/     Vite app
  bench/        bench.py, references (audio stays out of git)
  data/         gitignored
```

## Later (v2)

Split line, search across recordings, local-LLM summaries, LAN mode with accounts, fine-tuning on my corrected transcripts.

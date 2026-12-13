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

## Model choice is decided by benchmark

| Setup | Why it is in the test |
|---|---|
| Whisper large-v3, `language="hi"`, mixed-script `initial_prompt` | Baseline |
| Whisper large-v3, per-segment language detection (`multilingual=True`) | May keep English stretches in Latin |
| Whisper large-v3-turbo | Faster, check what accuracy it loses |
| Trelis/whisper-hinglish-preview | Hinglish fine-tune of large-v3, Apache-2.0 |
| shunyalabs/zero-stt-hinglish | Smaller Whisper-medium fine-tune for code-switching, check its OpenRAIL terms |

The winner has the lowest Hinglish word error rate among setups that meet the speed target. Report error rate twice: as written, and after romanizing both sides. A large gap between the two means the model hears correctly but picks the wrong script.

The Trelis model needs care. Its card asks for a language token plus `<|mixedcode|>` for code-switched audio, says nothing about timestamp support, and notes that its benchmark references write English loanwords in Devanagari. It may therefore fail requirement F5 even if its error rate is good. It is also a research preview, so pin the revision. To use it in faster-whisper it has to be converted with `ct2-transformers-converter`, and the custom token may force me to run it through `transformers` instead.

## GPU budget

Published figures for faster-whisper put large-v3 with int8 at roughly 2.9 GB at batch size 1 and 4.5 GB at batch size 8, so 6 GB is workable. These came from other GPUs. I have no confirmed memory figure for community-1, and pyannote's embedding step can be hungry. Phase 0 measures both. If diarization runs out of memory, lower its embedding batch size, then fall back to CPU and accept the slower run.

## Timestamps

Use faster-whisper's own word timestamps. WhisperX's forced alignment uses a language-specific model, and a Hindi one is a poor fit for Latin-script words in the same line. If line starts miss the target, or a fine-tune returns bad timings, try cutting audio with VAD first and transcribing each chunk, which bounds the error by the chunk edges.

## Offline and privacy

Set `HF_HUB_OFFLINE=1` after the first download and `PYANNOTE_METRICS_ENABLED=0` to turn off pyannote telemetry. Keep the Hugging Face token in `.env`, out of git.

## Security

Bind to `127.0.0.1` and reject unknown `Host` headers. LAN mode is off by default and refuses to start without a passcode. It is plain HTTP, so use it only on a network I trust.

Store uploads under generated IDs, never the client's filename. Run ffmpeg with an argument list (no shell) and `-protocol_whitelist file,pipe`. Reject files over 2 GB or 2 hours. Render transcript text as text, never as HTML.

## Failure handling

| Failure | Behaviour |
|---|---|
| Unreadable file | Job fails at `prepare` with a plain message |
| CUDA out of memory in transcribe | Retry once with `int8` |
| CUDA out of memory in diarize | Retry once on CPU |
| Diarization fails for another reason | Keep the transcript, label everything Speaker 1, show a warning |
| Worker or PC restarts mid-job | On startup, `running` jobs go back to `queued` |
| Disk full | Fail the job and keep the original upload |

## Testing

Unit tests for the merge step, SRT formatting and romanization. API tests with the pipeline replaced by a fake. One end-to-end run on a 60 second clip before each release. Benchmarks use `jiwer` for word error rate and `pyannote.metrics` for diarization error rate with a 0.25 s collar, overlap included.

## Environment notes

faster-whisper on GPU needs matching CUDA and cuDNN libraries, so follow its README for the installed version. This is the step most likely to eat an evening, especially on Windows.

## Licences

faster-whisper and Whisper weights are MIT. community-1 is CC-BY-4.0 (credit it in the README) and gated behind accepting terms. IndicXlit is MIT. The official IndicXlit package depends on Fairseq, which tends to break on new Python versions. A community CTranslate2 port exists; I have not tested it, so pin its revision if used.

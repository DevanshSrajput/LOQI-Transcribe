# Benchmark Report (`BENCHMARK.md`)

> **Status:** Harness implemented and verified on synthetic unit checks (`2026-12-29`). Multi-model Hinglish comparative run is **pending user ground-truth clips** (`Hindi`, `English`, `Hinglish`, and `1 noisy clip` per `PRD.md`).

## Phase 0 Measured Hardware Baseline (RTX 3050 6 GB)

- **Audio:** 7 English calls (`audio/`) + 60-minute composite stress WAV (`3,600.01 s`).
- **ASR (`faster-whisper large-v3`, `int8_float16`, `batch_size=1`):** `988.88 s` (`16.48 min`) for 60 min; `3,451 MiB` peak VRAM.
- **ASR (`faster-whisper large-v3`, `BatchedInferencePipeline`, `batch_size=4` on `3rd.wav` `15.9 min`):** `86.65 s` (`3.55x` faster than `308.02 s` unbatched).
- **Diarization (`pyannote/speaker-diarization-community-1`, `cuda` default batch):** `263.80 s` (`4.40 min`) for 60 min; `5,967 MiB` `nvidia-smi` peak (zero OOM).
- **Default Provisional Model (`ADR-004`):** `faster-whisper large-v3` (`int8_float16`, `batch_size=4`), stored per job (`jobs.asr_model`) and configurable via `ASR_MODEL` / CLI `--model` so any of the 5 setups in [bench.py](./bench/bench.py) can be benchmarked and swapped without schema or API changes.

## Candidate Setups Ready in `bench/bench.py`
1. `large-v3-hi-prompt` (Baseline / Provisional Default)
2. `large-v3-multilingual`
3. `large-v3-turbo`
4. `trelis-hinglish-preview` (requires CT2 conversion or transformers adapter; pin revision)
5. `shunyalabs-zero-stt-hinglish` (check OpenRAIL terms)

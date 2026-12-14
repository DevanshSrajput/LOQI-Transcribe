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


# Workflow: Debugging & Incident Triage

**Owner:** Assigned Engineer + Testing & Quality Engineer

## Procedure

1. **Isolate & Capture Evidence**
   - Collect exact error payload, job ID/stage (`prepare`, `transcribe`, `diarize`, `merge`), worker logs, and environment state (`.\scripts\audit-env.ps1`).
   - Classify failure against [Initial Docs/TRD.md](../../Initial%20Docs/TRD.md) failure table (unreadable media, CUDA OOM, diarization failure, worker crash, disk full).
2. **Reproduce Deterministically**
   - Create the smallest standalone reproduction (unit test, CLI invocation, or synthetic API request) before modifying code.
3. **Root-Cause Trace**
   - Trace all callers and process boundaries (API -> SQLite -> Worker -> Child Process -> `ffmpeg`/GPU) rather than patching a single symptom site.
4. **Fix & Regression Test**
   - Apply the minimal root-cause fix preserving data-loss guards and security checks.
   - Add a regression test that fails before the fix and passes after.
5. **Knowledge Capture**
   - Document verified environment quirks (e.g., Windows CUDA/cuDNN DLL paths, ffmpeg codec edge cases, IndicXlit dependencies) in [MEMORIES.md](../../MEMORIES.md).

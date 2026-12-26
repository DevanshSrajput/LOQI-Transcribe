# Benchmark Suite (`bench/`)

Evaluates candidate ASR setups from [TRD.md](../Initial%20Docs/TRD.md) against user-annotated ground-truth clips (`jiwer` WER as-written and romanized, `pyannote.metrics` DER with `0.25 s` collar, line start timing accuracy within `0.5 s`, and processing speed).

## Expected Ground-Truth Layout
Place test audio in `bench/audio/` (gitignored) and matching reference files in `bench/references/`:
- `<clip_stem>.txt` — hand-corrected mixed-script transcript
- `<clip_stem>.rttm` — reference speaker turns in standard RTTM format
- `<clip_stem>.times.json` — JSON array of hand-marked line start times in milliseconds (`[0, 4200, ...]`)

## Usage
```powershell
.\.venv\Scripts\python.exe -m bench.bench --clips-dir bench/audio --refs-dir bench/references
```

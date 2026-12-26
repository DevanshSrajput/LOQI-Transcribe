# Workspace Configuration Directory (`.config/`)

Holds technology-neutral workspace configuration templates and integration audit documentation until stack ADRs (`ADR-002`, `ADR-003`, `ADR-007`, `ADR-008`) are approved.

## Files

| File | Purpose | Activation Status |
|---|---|---|
| [.editorconfig](./.editorconfig) | Cross-editor formatting baseline (UTF-8, indentation, trailing whitespace). | Template ready; copy to repo root once VCS/stack initialized. |
| [env.example](./env.example) | Non-secret environment variable template (`HF_TOKEN`, `HF_HUB_OFFLINE`, `PYANNOTE_METRICS_ENABLED`, bind host). | Template ready; copy to `.env` (gitignored) during Phase 0. |
| [gitignore.template](./gitignore.template) | Baseline ignore rules covering `.env`, `data/`, audio/media fixtures, Python/Node build artifacts. | Template ready; copy to `.gitignore` when `git init` runs (`ADR-007`). |


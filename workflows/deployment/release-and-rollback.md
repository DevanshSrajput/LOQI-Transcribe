# Workflow: Local Release, Packaging & Rollback

**Owner:** DevOps & Deployment Engineer
**Approval:** Requires explicit Human User sign-off before tagging/releasing.

## Local Release Readiness Checklist

1. **Pre-Release Verification**
   - Complete [solid-os-scorecard.md](../../standards/production-readiness/solid-os-scorecard.md).
   - Confirm [README.md](../../README.md) setup instructions work cleanly on a fresh environment/venv and include required model attributions (`speaker-diarization-community-1` `CC-BY-4.0`).
2. **Pre-Migration Data Safety**
   - Back up `data/app.db` before applying any numbered `.sql` migration (`PRAGMA user_version`).
3. **Offline & Localhost Hardening**
   - Confirm default bind `127.0.0.1`, `Host` header validation, `HF_HUB_OFFLINE=1`, `PYANNOTE_METRICS_ENABLED=0`, and bundled offline fonts (`Noto Sans Devanagari`).
4. **Post-Start Smoke Test**
   - Verify `/health` reports GPU visible, models cached, `ffmpeg` present, and worker heartbeat active.
   - Run 60-second audio upload -> transcribe -> diarize -> edit -> export smoke flow.

## Rollback Strategy

1. **Application / Dependency Regression:** Revert to previous Git tag/commit and re-sync pinned lockfiles (`uv sync --frozen` / `npm ci`) and pinned model revisions.
2. **Schema Migration Failure:** Stop API and worker cleanly, restore pre-upgrade `data/app.db` backup, verify `PRAGMA user_version`, and restart previous version.
3. **Interrupted Job Recovery:** Restarting the worker automatically moves stale `running` jobs back to `queued` (up to max attempt limit) without deleting source uploads.

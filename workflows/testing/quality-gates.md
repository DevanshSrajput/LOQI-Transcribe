# Workflow: Testing & Quality Gates

**Owner:** Testing & Quality Engineer *(Independent Validator)*

## Execution Order

1. **Static & Security Gate (CPU)**
   - Verify formatting, lint rules, and static types (once stack tooling is configured per `ADR-002`).
   - Run secret scan and dependency vulnerability audit; verify zero secrets or `data/` artifacts staged.
   - Audit trust boundaries: no `shell=True`, no unescaped HTML rendering, no client-filename path construction, no unparameterized SQL.
2. **Automated Test Suites (CPU)**
   - Run pure unit tests (`merge`, `romanize`, `export` formats).
   - Run API & worker integration tests with fake pipeline (verify `409` stale revision, cancel, retry, crash recovery).
3. **Accessibility & UI Gate (WCAG 2.2 AA)** *(When UI changes)*
   - Verify keyboard-only navigation across all interactive controls, non-conflicting shortcuts while typing, focus visibility, and light/dark theme contrast.
   - Use `browser` subagent / `a11y-debugging` to confirm zero serious/critical violations.
4. **Hardware / Release Gate (RTX 3050 6 GB)** *(Phase milestones & releases)*
   - Run 60-second real audio E2E flow or `bench.py` per [Initial Docs/Implementation_Flow.md](../../Initial%20Docs/Implementation_Flow.md).
   - Verify offline execution (`HF_HUB_OFFLINE=1`, `PYANNOTE_METRICS_ENABLED=0`).
5. **Reporting Rule**
   - Report exact commands executed, exact counts/outputs, and explicitly mark any mocked, filtered, or hardware-skipped checks. Never claim untested features work.

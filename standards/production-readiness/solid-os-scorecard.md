# SOLID OS Readiness Scorecard

Use this scorecard at the end of every phase (`Phase 0` through `Phase 5`) and before any release.

| Pillar | Gate ID | Criterion | Verification Method | Target |
|---|---|---|---|---|
| **S** | `S-1` | Code lint, format, and static typing clean | Automated CLI check | `0 errors` |
| **S** | `S-2` | Pure domain logic unit-tested | Automated unit suite | `100% pass` |
| **S** | `S-3` | No unapproved over-engineering / duplication | `ponytail-review` + peer review | `Approved` |
| **O** | `O-1` | Reproducible environment from `README.md` | Fresh install smoke test | `Pass` |
| **O** | `O-2` | Worker restart & failure table recovery | Fault-injection / integration test | `100% cases pass` |
| **O** | `O-3` | `/health` exposes GPU, models, ffmpeg, heartbeat | API check + manual verify | `200 OK / accurate` |
| **L** | `L-1` | ADRs updated for all stack/architecture choices | Audit [DECISIONS.md](../../DECISIONS.md) | `Up to date` |
| **L** | `L-2` | Memories reflect discoveries & verified constraints | Audit [MEMORIES.md](../../MEMORIES.md) | `Up to date` |
| **L** | `L-3` | Forward-only numbered DB migrations | Migration test on sample DB | `Clean upgrade` |
| **I** | `I-1` | API contract & uniform error envelope enforced | API integration tests (fake pipeline) | `100% pass` |
| **I** | `I-2` | Offline execution verified (`HF_HUB_OFFLINE=1`) | Offline smoke run | `Pass` |
| **I** | `I-3` | Model/library licenses & attributions documented | License audit | `Complete` |
| **D** | `D-1` | Security baseline (SAST, deps, secrets, Host/path) | Automated scans + security tests | `0 high/critical` |
| **D** | `D-2` | Accessibility conformance | Keyboard + contrast + `a11y-debugging` | `WCAG 2.2 AA` |
| **D** | `D-3` | Performance & ML accuracy benchmarks | `bench.py` + 60s E2E release check | `<= 20 min/hr`, WER/DER targets |

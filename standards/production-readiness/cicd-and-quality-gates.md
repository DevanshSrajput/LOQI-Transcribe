# CI/CD Strategy & Technology-Neutral Quality Infrastructure

> **Constraint:** No language-specific linters, test frameworks, or CI runner configs are installed yet because `ADR-002` (application stack) and `ADR-007` (VCS/CI platform) are still pending. This document defines the target architecture and the **Pending Implementation Checklist**.

---

## 1. Technology-Neutral Quality Assurance Architecture

| Check Category | Purpose | Candidate Tooling (Pending Stack Lock) | Execution Stage |
|---|---|---|---|
| **Formatting** | Deterministic whitespace/style | Python formatter + JS/TS formatter (e.g., `ruff format`, `prettier`) | Pre-commit & PR CI |
| **Linting** | Bug patterns, dead code, complexity | Python linter + TS/React/a11y linter (e.g., `ruff`, `eslint` + `jsx-a11y`) | Pre-commit & PR CI |
| **Type Checking** | Catch contract mismatches statically | Static type checker (`mypy`/`pyright`, `tsc --noEmit`) | PR CI |
| **Static Analysis & SAST** | Insecure patterns (`shell=True`, SQL concat, XSS sinks) | SAST scanner (`bandit` / `semgrep` / `ruff S` rules) | PR CI |
| **Dependency Scanning** | Known CVEs in locked dependencies | Ecosystem vulnerability audit (`pip-audit`, `npm audit`) | PR CI & Weekly |
| **Secret Detection** | Prevent tokens/keys in commits | Secret scanner (`gitleaks` or `detect-secrets`) | Pre-commit & PR CI |
| **Unit Testing** | Pure domain logic (`merge`, `romanize`, `export`) | Fast CPU-only test runner (`pytest`, `vitest`) | Every PR |
| **Integration Testing** | DB migrations, API endpoints, worker recovery | API tests using fake ML pipeline | Every PR |
| **End-to-End & A11y Testing** | Full UI flow, audio seek, keyboard/contrast | Headless browser E2E + axe/Chrome DevTools a11y | Pre-release / Main |
| **GPU Benchmark Gate** | WER, DER, timing error, 6 GB VRAM ceiling | Local RTX 3050 benchmark (`bench.py`, 60s E2E clip) | Local Hardware Gate |

---

## 2. CI/CD Pipeline Strategy

Because CI runners typically lack an RTX 3050 GPU and large gated Hugging Face model weights, CI/CD uses a **Split Two-Tier Gate**:

1. **Automated Cloud/Local CPU Pipeline (Every PR & Push to `main`):**
   - Stage 1 (`fast-static`): Secret scan -> Formatting check -> Linting -> Type checking -> SAST.
   - Stage 2 (`build-and-unit`): Build frontend assets + run backend/frontend unit tests + run API/worker integration tests with a **fake ML pipeline**.
   - Stage 3 (`supply-chain`): Dependency vulnerability audit (`lockfile`-pinned).
2. **Local Hardware-in-the-Loop Gate (Before Milestones & Releases):**
   - Run 60-second real audio E2E clip on RTX 3050 (6 GB) verifying `prepare -> transcribe -> diarize -> merge -> romanize -> export`.
   - Verify offline mode (`HF_HUB_OFFLINE=1`), `/health`, and fresh startup script.


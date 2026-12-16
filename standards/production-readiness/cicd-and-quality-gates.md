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

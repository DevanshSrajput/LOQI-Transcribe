# WORKFLOWS.md — Standardized Engineering Workflows

> **Purpose:** End-to-end operational procedures governing how work is planned, built, verified, released, and maintained in the **Transcriber** repository.
> **Detailed Runbooks:** See [workflows/](./workflows/README.md) and [agents/README.md](./agents/README.md).

---

## Lifecycle Overview

```text
Requirement Analysis -> Technical Exploration -> Feature Planning & ADR
  -> Architecture Design -> Implementation -> Independent QA & Security/A11y Gates
  -> Code Review -> Git Integration -> CI/CD & Release -> Monitoring & Rollback
```

---

## 1. Requirement Analysis
- **Owner:** Planning & Architecture Engineer (with Design Engineer for UI/UX flows).
- **Inputs:** User request, [Initial Docs/PRD.md](./Initial%20Docs/PRD.md), [MEMORIES.md](./MEMORIES.md).
- **Procedure:**
  1. Classify scope (`v1` vs `out-of-scope` vs `v2` backlog).
  2. Identify functional requirements, privacy/offline constraints, and measurable acceptance criteria (WER, DER, latency, WCAG 2.2 AA).
  3. Record verified facts vs assumptions in [MEMORIES.md](./MEMORIES.md) and resolve ambiguities with the user before designing.

## 2. Research & Technical Exploration
- **Owner:** Planning & Architecture Engineer (Design Engineer for UX/a11y patterns).
- **Tools:** `context7` MCP (library docs), `search_web`, `research` subagent, isolated benchmark scripts (e.g., Phase 0/1 GPU proofs).
- **Procedure:**
  1. Verify primary documentation, licensing, and hardware/OS constraints (Windows + RTX 3050 6 GB).
  2. Log findings and verified reference links in [references/](./references/README.md) and [MEMORIES.md](./MEMORIES.md).
  3. Never install dependencies globally; test hypotheses in isolated environments after user approval.

## 3. Feature Planning
- **Owner:** Planning & Architecture Engineer.
- **Procedure:**
  1. Break work into vertical, verifiable slices aligned with `Implementation_Flow.md` phases (Phase 0 GPU Proof -> Phase 1 Benchmark -> Phase 2 Pipeline CLI -> Phase 3 Backend -> Phase 4 Frontend -> Phase 5 Hardening).
  2. Define explicit entry criteria, exit criteria, and owning agents for each slice.
  3. Obtain human approval for milestone plans and stack-affecting decisions.

## 4. Architecture Design
- **Owner:** Planning & Architecture Engineer (reviewed by Security/Testing & DevOps).
- **Procedure:**
  1. Define module boundaries, data contracts, failure modes, and process isolation rules in adherence to SOLID OS ([standards/architecture/](./standards/architecture/README.md)).
  2. Draft or update an ADR in [DECISIONS.md](./DECISIONS.md) detailing options considered, trade-offs, and rejected alternatives.
  3. Confirm backward compatibility with stored schemas/migrations before implementation begins.

## 5. Development & Implementation
- **Owner:** Development Engineer (Design Engineer for UI components & styles).
- **Procedure:**
  1. Read relevant context (`AGENTS.md`, `MEMORIES.md`, `DECISIONS.md`, target files) before editing.
  2. Apply `ponytail` discipline: reuse existing utilities/stdlib, avoid speculative abstractions, keep diffs minimal and clean, while never skipping boundary validation, data-loss prevention, error handling, security, or accessibility.
  3. Write unit/contract tests alongside implementation; keep `data/` and secrets out of tracked files.

## 6. Testing & Quality Assurance
- **Owner:** Testing & Quality Engineer *(Independent Verifier)*.
- **Procedure:** See [workflows/testing/quality-gates.md](./workflows/testing/quality-gates.md).
  1. Execute static checks (lint, format, type-check, SAST, secret scan, dependency audit).
  2. Execute automated tests (unit, integration/API with fakes, E2E/browser verification).
  3. Verify WCAG 2.2 AA compliance (`a11y-debugging` / keyboard & contrast checks) on UI changes.
  4. Record exact scope, pass/fail output, and any skipped/mocked conditions. Never report unrun checks as passing.

## 7. Debugging & Troubleshooting
- **Owner:** Assigned Engineer + Testing & Quality Engineer.
- **Procedure:** See [workflows/debugging/incident-triage.md](./workflows/debugging/incident-triage.md).
  1. Reproduce deterministically with minimal test case or log capture.
  2. Trace root cause across callers/stages rather than patching symptoms.
  3. Verify fix with regression test covering the exact failure mode.
  4. Log non-obvious root causes and environment gotchas (e.g., CUDA/cuDNN, Windows paths, FFmpeg codecs) in [MEMORIES.md](./MEMORIES.md).

## 8. Code Reviews
- **Owners:** Planning & Architecture Engineer (architecture/scope), Testing & Quality Engineer (correctness/tests/security/a11y), `ponytail-review` (over-engineering check).
- **Checklist:**
  - Matches ADR and requirement scope?
  - Respects SOLID principles and single-responsibility boundaries?
  - Trust boundaries validated, no HTML injection, no shell=True, no secrets?
  - WCAG 2.2 AA preserved?
  - Verified test results attached after final edit?

## 9. Git Workflows
- **Owner:** All Agents; enforced by DevOps & Deployment Engineer.
- **Standard:**
  - Initialize Git before Phase 0 code begins (`ADR-007`).
  - Short-lived feature/fix branches (`feat/<topic>`, `fix/<topic>`, `chore/<topic>`).
  - Conventional Commits; no direct commits of secrets, media files, model weights, or `data/`.
  - Rebase/squash or clean merge after quality gates pass.

## 10. CI/CD
- **Owner:** DevOps & Deployment Engineer.
- **Strategy:** See [standards/production-readiness/cicd-and-quality-gates.md](./standards/production-readiness/cicd-and-quality-gates.md).
  - Fast CPU-compatible CI checks on every PR (lint, type-check, unit/API tests with fakes, SAST, secret scan, frontend build + a11y lint).
  - Manual/local hardware-in-the-loop gate for GPU transcription/diarization benchmarks (RTX 3050 6 GB).

## 11. Deployment & Release
- **Owner:** DevOps & Deployment Engineer (requires Human Approval).
- **Procedure:** See [workflows/deployment/release-and-rollback.md](./workflows/deployment/release-and-rollback.md).
  - Because v1 is local-first (no cloud hosting), "deployment" means reproducible local packaging/startup (`start` script, bundled offline fonts, pinned dependencies, offline HF cache check, `/health` verification).
  - Verify fresh-environment install from `README.md` instructions before tagging a release.

## 12. Production Monitoring & Health
- **Owner:** DevOps & Deployment Engineer.
- **Targets:**
  - Local `/health` readiness (GPU visibility, required model files present, `ffmpeg` available, worker heartbeat freshness).
  - Structured worker/API logs with job IDs, stage timings, VRAM/OOM fallback counters, and disk-space warnings.

## 13. Maintenance & Rollback
- **Owner:** DevOps & Deployment Engineer & Planning & Architecture Engineer.
- **Procedure:**
  - **Database Migrations:** Forward-only numbered `.sql` migrations tracked via `PRAGMA user_version`; always back up `data/app.db` before running schema upgrades.
  - **Model/Dependency Pinning:** Pin model revisions and lockfiles; rollback by reverting lockfile/model revision tag and restoring pre-migration DB snapshot if schema changed.
  - **Job Recovery:** Worker startup automatically resets stale `running` jobs back to `queued` (up to max retry threshold) and cleans orphan media directories only when no DB row exists.

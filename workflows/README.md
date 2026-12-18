# Operational Workflows (`workflows/`)

Detailed, role-assigned runbooks implementing [WORKFLOWS.md](../WORKFLOWS.md).

| Subdirectory | Runbook | Purpose |
|---|---|---|
| [development/](./development/feature-delivery.md) | Feature Delivery Runbook | End-to-end feature execution from PRD/ADR check to PR readiness. |
| [testing/](./testing/quality-gates.md) | Quality Gates Runbook | Independent QA, static checks, security, accessibility (WCAG 2.2 AA), and benchmark validation. |
| [debugging/](./debugging/incident-triage.md) | Incident & Bug Triage Runbook | Deterministic reproduction, root-cause tracing, and Windows/CUDA/FFmpeg diagnostics. |
| [deployment/](./deployment/release-and-rollback.md) | Release & Rollback Runbook | Local packaging, offline readiness check, DB backup/migration safety, and rollback. |

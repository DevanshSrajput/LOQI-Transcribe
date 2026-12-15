# SOLID OS — Engineering Operating Framework

**SOLID OS** is the project-wide operating framework governing software quality, operational reliability, lifecycle execution, interoperability, and delivery readiness for **Transcriber**.

---

## Five Pillars & Measurable Acceptance Criteria

| Pillar | Focus Areas | Measurable Acceptance Criteria | Detailed Standard |
|---|---|---|---|
| **S — Software Engineering Standards** | Maintainable architecture, SOLID principles, clean code, modularity, reusability, consistent conventions | 100% static lint/format/type-check pass; zero duplicated non-trivial business logic; all modules honor SRP & boundary validation; public contracts & non-obvious invariants documented. | [engineering/](./engineering/README.md) |
| **O — Operational Excellence** | Reproducible environments, automated workflows, CI/CD readiness, logging/monitoring, failure recovery | Fresh environment setup succeeds solely via `README.md`; lockfiles pin all deps; structured logs include job/request ID without secrets; `/health` reports dependencies & worker heartbeat; worker recovers stale `running` jobs on restart. | [production-readiness/](./production-readiness/README.md) |
| **L — Lifecycle Management** | Requirement tracking, planning/iteration, dev/test lifecycle, release management, maintenance | Every deliverable maps to a PRD requirement or ADR; ADRs updated before stack/schema changes; test evidence recorded after final edit; forward-only numbered migrations with pre-migration backup. | [WORKFLOWS.md](../WORKFLOWS.md) |
| **I — Integration & Interoperability** | API standards, MCP integrations, external service/CLI integration, dependency management, agent communication | Versioned/documented HTTP API & consistent error envelope (`{"error":{"code","message"}}`); external tools invoked via argument lists (no shell); offline-capable execution after setup; MCP & agent handoffs follow [agents/README.md](../agents/README.md). | [architecture/](./architecture/README.md) |
| **D — Delivery & Deployment** | Quality gates, security validation, WCAG 2.2 AA accessibility, performance standards, deployment verification | Zero high/critical SAST or dependency vulnerabilities; zero secrets in VCS; WCAG 2.2 AA checks pass; PRD quality & speed targets (`<= 20 min/hr` on RTX 3050 6 GB, WER/DER thresholds) measured & met; local release smoke test passes. | [accessibility/](./accessibility/README.md), [security/](./security/README.md), [production-readiness/](./production-readiness/solid-os-scorecard.md) |

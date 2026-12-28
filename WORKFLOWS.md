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

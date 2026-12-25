---
name: solid-os-orchestrator
description: >-
  Orchestrates multi-agent software lifecycle work in the Transcriber repository
  using SOLID OS standards, ADR governance, and Antigravity's define_subagent /
  invoke_subagent system. Use when planning, building, testing, or releasing
  features across multiple engineering roles.
---

# SOLID OS Multi-Agent Orchestrator

Use this workspace skill when coordinating non-trivial lifecycle work in the **Transcriber** repository.

## 1. Pre-Flight Context Check
Before delegating or editing:
1. Verify current project facts and pending decisions in [MEMORIES.md](../../../MEMORIES.md) and [DECISIONS.md](../../../DECISIONS.md).
2. Confirm rules in [AGENTS.md](../../../AGENTS.md) and phase workflow in [WORKFLOWS.md](../../../WORKFLOWS.md).
3. Respect approval gates: never install dependencies, initialize Git, or lock stack ADRs without user confirmation.


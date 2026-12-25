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

## 2. Instantiating the Five Specialized Agents
Antigravity defines custom subagents per session via `define_subagent` and launches them via `invoke_subagent`:
1. Read the relevant charter under `agents/<role>/README.md`:
   - [design-engineer](../../../agents/design-engineer/README.md)
   - [architecture-engineer](../../../agents/architecture-engineer/README.md)
   - [development-engineer](../../../agents/development-engineer/README.md)
   - [testing-engineer](../../../agents/testing-engineer/README.md)
   - [devops-engineer](../../../agents/devops-engineer/README.md)
2. Call `define_subagent` using the charter's responsibilities, boundaries, and tool flags (`EnableWriteTools`, `EnableMCPTools`, `EnableSubagentTools`).
3. Call `invoke_subagent` with a clear handoff brief naming:
   - Exact PRD requirement (`F1`–`F10`) or Phase (`Phase 0`–`Phase 5`).
   - Exact owned file paths (disjoint across parallel workers).
   - Required verification outputs.
4. For UI/a11y browser checks, delegate directly to the built-in `browser` subagent; for broad read-only exploration, use `research`.

## 3. Mandatory Gate Sequence
1. **Planning & Architecture Engineer** decomposes scope and verifies ADR alignment.
2. **Design / Development / DevOps Engineers** execute within disjoint file boundaries.
3. **Testing & Quality Engineer** independently runs checks and verifies [solid-os-scorecard.md](../../../standards/production-readiness/solid-os-scorecard.md) before marking work done.

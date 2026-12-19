# Specialized Engineering Agents & Collaboration Protocol

## 1. Antigravity Platform Mapping (Verified Architecture)

Antigravity does **not** statically auto-register subagent types from arbitrary Markdown files in `agents/`. Instead, verified platform capabilities work as follows:
1. **Always-On Constitution:** [AGENTS.md](../AGENTS.md) at repository root is automatically discovered and injected as workspace rules (`<= 24 KB` limit).
2. **On-Demand Skills:** [.agents/skills/solid-os-orchestrator/SKILL.md](../.agents/skills/solid-os-orchestrator/SKILL.md) is automatically discovered via progressive disclosure.
3. **Runtime Subagents:** The primary session instantiates the five specialized roles on demand via `define_subagent` + `invoke_subagent` (passing each role's charter from `agents/<role>/README.md` as its `SystemPrompt`), alongside built-in `research` (read-only) and `browser` (Chrome DevTools UI verification) subagents.

---

## 2. Five Specialized Engineering Agents

| Agent | Directory | Primary Mandate | Key Capabilities & Skills |
|---|---|---|---|
| **1. Design Engineer** | [design-engineer/](./design-engineer/README.md) | UX architecture, UI design system, WCAG 2.2 AA accessibility, responsive layouts, Devanagari/Latin typography | `chrome-devtools`, `a11y-debugging`, `browser` subagent |
| **2. Planning & Architecture Engineer** *(Primary Coordinator)* | [architecture-engineer/](./architecture-engineer/README.md) | Requirement analysis, technical research, system architecture, ADR governance, task decomposition, coordination | `context7-mcp`, `research` subagent, `ml-best-practices` |
| **3. Development Engineer** | [development-engineer/](./development-engineer/README.md) | Backend, frontend, API endpoints, SQLite schema/migrations, ML pipeline stages, unit tests | `ponytail`, `ponytail-review`, `context7-mcp`, `react-best-practices`, `managing-python-dependencies` |
| **4. Testing & Quality Engineer** *(Independent Validator)* | [testing-engineer/](./testing-engineer/README.md) | Unit/integration/E2E/regression tests, static analysis, SAST, security & WCAG 2.2 AA verification, quality gates | `a11y-debugging`, `ponytail-review`, `browser` subagent |
| **5. DevOps & Deployment Engineer** | [devops-engineer/](./devops-engineer/README.md) | Environments, `uv`/Node reproducibility, CI/CD, logging/monitoring, `/health`, local packaging, rollback | `managing-python-dependencies`, `accidental-data-loss-prevention` |

---

## 3. Agent Collaboration Protocol

### Ownership & Role Boundaries
- **Primary Coordinator:** **Planning & Architecture Engineer** owns requirement breakdown, dependency sequencing, task delegation, and ADR maintenance.
- **Independent Verification:** **Testing & Quality Engineer** independently validates deliverables. The Development or Design Engineer must never self-certify final quality gates.
- **No Silent Overwrites:** No agent may overwrite another agent's artifacts or modify shared contracts (`Backend_Schema`, API shapes, `DECISIONS.md`, `AGENTS.md`) without coordination through the Planning & Architecture Engineer and recording an ADR/memory update.

### Communication & Task Handoffs
Every task handoff between agents must specify in a structured brief:
1. **Goal & Requirement Link:** PRD ID (`F1`–`F10`) or Phase (`Phase 0`–`Phase 5`).
2. **Owned Scope & Files:** Exact files/directories the receiving agent may edit.
3. **Relevant Decisions & Constraints:** Applicable ADRs from [DECISIONS.md](../DECISIONS.md) and facts from [MEMORIES.md](../MEMORIES.md).
4. **Exit Criteria:** Exact checks, tests, or artifacts proving completion.

### Shared Context & Memory Synchronization
- Before starting work, every agent reads [AGENTS.md](../AGENTS.md), relevant sections of [MEMORIES.md](../MEMORIES.md), and relevant ADRs in [DECISIONS.md](../DECISIONS.md).
- Discoveries (benchmarks, environment quirks, bugs, new assumptions) must be surfaced back to the coordinator and recorded in [MEMORIES.md](../MEMORIES.md) under the correct classification (`Verified Fact` vs `Assumption` vs `Pending Decision`).

### Dependency Management & Parallel Execution Rules
- **Parallel Allowed:** Independent read-only research, independent UI/backend work against an already-accepted API contract, or writing independent documentation/reference files with disjoint file ownership.
- **Sequential Required:** Phase gates (`Phase 0` -> `Phase 1` -> `Phase 2`), schema migrations, edits touching shared files, and Testing & Quality Engineer sign-off after implementation edits finish.
- **Isolated Workspaces:** When multiple agents edit concurrently, assign disjoint files or use `invoke_subagent` `Workspace: "branch"` / `"share"` so edits never collide.

### Conflict Resolution
1. Technical or contract disagreements escalate to **Planning & Architecture Engineer**.
2. Quality, security, or accessibility gate disagreements escalate to **Testing & Quality Engineer** + **Planning & Architecture Engineer** against SOLID OS standards ([standards/](../standards/README.md)); safety/a11y/security standards win over convenience.
3. Unresolved architectural trade-offs or scope changes escalate to the **Human User** with explicit options recorded in [DECISIONS.md](../DECISIONS.md).

### Mandatory Human Approval Checkpoints
Agents **must pause and obtain user confirmation** before:
1. Accepting or changing major stack/architecture ADRs (`ADR-002`–`ADR-007`).
2. Initializing Git/remotes or creating external accounts/integrations.
3. Installing ML/CUDA/application packages or downloading large model weights.
4. Running destructive operations (deleting data, dropping tables, resetting branches).
5. Publishing or tagging a release.

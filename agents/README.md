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

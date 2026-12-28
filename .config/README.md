# Workspace Configuration Directory (`.config/`)

Holds technology-neutral workspace configuration templates and integration audit documentation until stack ADRs (`ADR-002`, `ADR-003`, `ADR-007`, `ADR-008`) are approved.

## Files

| File | Purpose | Activation Status |
|---|---|---|
| [.editorconfig](./.editorconfig) | Cross-editor formatting baseline (UTF-8, indentation, trailing whitespace). | Template ready; copy to repo root once VCS/stack initialized. |
| [env.example](./env.example) | Non-secret environment variable template (`HF_TOKEN`, `HF_HUB_OFFLINE`, `PYANNOTE_METRICS_ENABLED`, bind host). | Template ready; copy to `.env` (gitignored) during Phase 0. |
| [gitignore.template](./gitignore.template) | Baseline ignore rules covering `.env`, `data/`, audio/media fixtures, Python/Node build artifacts. | Template ready; copy to `.gitignore` when `git init` runs (`ADR-007`). |

## Antigravity Integrations Status (`2026-12-29`)

- **Configured & Active Globally:**
  - `ponytail` plugin (minimalism & YAGNI review skills).
  - `context7` plugin & `context7_context7` MCP (live library documentation lookup).
  - `chrome-devtools-plugin` (a11y, LCP, memory, and browser debugging skills; runtime browser automation via `browser` subagent).
  - `dak` (`managing-python-dependencies`, `ml-best-practices`) & `vercel-plugin` (`react-best-practices`).
- **Configured at Workspace Level:**
  - [AGENTS.md](../AGENTS.md) (always-on constitution; kept under 24 KB Antigravity rule cap).
  - [.agents/skills/solid-os-orchestrator/SKILL.md](../.agents/skills/solid-os-orchestrator/SKILL.md) (workspace-scoped multi-agent orchestration skill).
- **Unavailable / Deferred:**
  - `rtk` (Rust Token Killer) is **not installed** on this machine; `.agents/hooks.json` is intentionally omitted until `rtk` and stack test/lint commands exist (`ADR-008`).

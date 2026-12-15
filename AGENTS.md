# AGENTS.md — Central Engineering Constitution

> **Scope:** Repository-wide engineering constitution for the **Transcriber** project.
> **Precedence:** Always-on workspace rules. Must remain concise and technology-agnostic until an ADR in [DECISIONS.md](./DECISIONS.md) locks a stack choice. Detailed frameworks and checklists live in [standards/](./standards/README.md) and [workflows/](./workflows/README.md).

---

## 1. Purpose & Non-Negotiable Principles

1. **Preserve Initial Planning:** Files in [Initial Docs/](./Initial%20Docs/) are source planning artifacts. Never overwrite or delete them without explicit user approval.
2. **Evidence Over Assumption:** Never fabricate tool availability, library support, benchmark numbers, or test passes. Verify against actual files, commands, or authoritative references.
3. **YAGNI & Simplicity:** Solve the concrete requirement with the minimal, clearest design that upholds correctness, security, and accessibility. Avoid speculative abstractions, premature dependencies, and dead flexibility.
4. **Local-First Privacy Constraint:** Core user data (audio, transcripts, local databases) must stay on the user's machine with zero mandatory cloud runtime cost unless an explicit ADR changes this constraint.
5. **No Silent Overwrites:** No agent may silently overwrite another agent's deliverable or alter shared architectural decisions without recording the change in [DECISIONS.md](./DECISIONS.md) and [MEMORIES.md](./MEMORIES.md).

---

## 2. General Coding Standards

- **Clarity First:** Optimize code for reading and 3 a.m. debugging, not cleverness.
- **Small, Single-Purpose Units:** Keep functions and modules focused with shallow nesting and early returns.
- **No Duplication:** Extract shared helpers or data-driven tables when two or more code paths duplicate non-trivial logic.
- **Uniform Variant Handling:** Prefer mappings, tables, or shared pipelines over sprawling conditional branches.
- **Deterministic Boundaries:** Validate all external inputs (files, user input, IPC payloads, HTTP params, environment config) at system trust boundaries.
- **Reproducibility:** Pin versions, avoid global mutable state, and keep local data/artifacts cleanly separated from source code.

---

## 3. SOLID Principles (Technology-Agnostic)

| Principle | Operational Rule in This Repository |
|---|---|
| **S — Single Responsibility** | Separate transport/UI, job orchestration, domain processing, and persistence so each module has one reason to change. |
| **O — Open/Closed** | Design pipelines, exporters, and model adapters around clear contracts so new formats or stages plug in without rewriting core orchestrators. |
| **L — Liskov Substitution** | Any fake, test double, or alternative provider (e.g., ASR/diarization adapter) must honor the exact contract, error semantics, and invariants of its abstraction. |
| **I — Interface Segregation** | Keep module interfaces narrow; consumers depend only on the operations and fields they actually use. |
| **D — Dependency Inversion** | High-level domain workflows depend on abstract contracts/ports, not concrete vendor SDKs, subprocess commands, or storage drivers. |

---

## 4. Naming Conventions & Code Organization

- **Files & Directories:** Use consistent, predictable casing per ecosystem once chosen (`snake_case` for Python modules/scripts, `kebab-case` or `PascalCase` per frontend convention). Never mix conventions within the same layer.
- **Identifiers:** Use descriptive, domain-accurate names (`recording`, `segment`, `speaker`, `job`, `revision`) matching [Initial Docs/](./Initial%20Docs/) terminology. Avoid cryptic abbreviations except established domain acronyms (`WER`, `DER`, `SRT`, `VAD`, `ASR`, `API`, `CLI`).
- **Constants & Config:** Uppercase `SNAKE_CASE` for environment variables and compile-time constants; group runtime settings in explicit configuration schemas.
- **Separation of Concerns:** Keep source code, tests, benchmarks, operational scripts, documentation, and runtime `data/` strictly separated. Never commit generated media, model weights, or user data.

---

## 5. Security Standards

- **Zero Secrets in VCS:** Never commit tokens (e.g., Hugging Face tokens), passcodes, `.env` files, or credentials. Provide templates (`.config/env.example`) only.
- **Untrusted Input & Files:** Never trust client-supplied filenames, MIME types, or paths; generate internal IDs for storage and sanitize path traversal.
- **Safe Process Execution:** Invoke external binaries (such as `ffmpeg`/`ffprobe`) using argument arrays without shell interpolation, and restrict allowed protocols.
- **Safe Rendering:** Treat all transcribed, edited, or imported text as plain text—never inject unescaped content into HTML/DOM sinks.
- **Network Exposure:** Default local services to loopback binding (`127.0.0.1`), validate `Host` headers, and enforce explicit authentication/passcode checks before enabling any LAN exposure.
- **Dependency Hygiene:** Audit dependencies and run vulnerability/SAST/secret checks before release (see [standards/security/](./standards/security/README.md)).

---

## 6. Performance Guidelines

- **Resource-Aware Execution:** Respect hardware ceilings (target: 6 GB VRAM GPU, single-user local PC). Isolate heavy compute stages when needed to guarantee memory/VRAM release.
- **Non-Blocking I/O & UI:** Keep interactive APIs and UI threads responsive; offload long-running work to background workers/processes.
- **Large Payload Handling:** Support range streaming for media and viewport virtualization/windowing for long transcripts when rendering cost grows.
- **Measure Before Optimizing:** Benchmark against concrete targets before introducing caching or complexity.

---

## 7. Accessibility Requirements (WCAG 2.2 AA)

- **Target Standard:** All user-facing interfaces must conform to **WCAG 2.2 Level AA** (see [standards/accessibility/wcag-2.2-aa.md](./standards/accessibility/wcag-2.2-aa.md)).
- **Keyboard Operability:** Every interactive workflow must be reachable and operable via keyboard alone, with visible focus indicators and non-conflicting shortcuts.
- **Non-Color Indicators:** Never rely on color alone (e.g., speaker chips must pair color with text labels/names).
- **Offline Typography & Contrast:** Bundle required scripts/fonts (including Devanagari support) locally with compliant contrast ratios (`>= 4.5:1` normal text, `>= 3:1` large text/UI components).

---

## 8. Documentation, Error Handling & Logging

- **Documentation:** Document non-obvious *why* decisions, invariants, public interfaces, and setup/runbooks. Keep [MEMORIES.md](./MEMORIES.md), [DECISIONS.md](./DECISIONS.md), and [WORKFLOWS.md](./WORKFLOWS.md) synchronized with project state.
- **Error Handling:** Fail loudly at boundaries with structured, user-safe error messages; never swallow exceptions silently. Distinguish recoverable operational errors from fatal bugs.
- **Logging:** Emit structured, contextual logs (timestamp, level, component, job/request ID) without leaking secrets, PII, or raw sensitive media paths.

---

## 9. Git & Version Control Practices

- **Atomic Commits:** One logical change per commit using Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`).
- **Branch Discipline:** Keep `main` always buildable and tested; perform feature and experiment work on scoped branches once VCS is initialized.
- **Ignored Artifacts:** Exclude runtime data (`data/`), local `.env`, model caches, test audio clips, and build outputs from version control.

---

## 10. Agent Collaboration, Review & Approval Rules

Five specialized roles govern lifecycle work (charters in [agents/README.md](./agents/README.md)):
1. **Design Engineer** — UX/UI, design system, accessibility, responsiveness.
2. **Planning & Architecture Engineer** *(Primary Coordinator)* — requirements, research, architecture, ADRs, task decomposition, delegation.
3. **Development Engineer** — backend, frontend, API, data layer, pipeline implementation.
4. **Testing & Quality Engineer** *(Independent Verifier)* — unit/integration/E2E, static/security/accessibility verification, quality gates.
5. **DevOps & Deployment Engineer** — environments, build automation, CI/CD, logging, monitoring, release/rollback.

**Mandatory Collaboration Rules:**
- **Coordination:** Planning & Architecture Engineer decomposes tasks and coordinates handoffs via [DECISIONS.md](./DECISIONS.md) and [MEMORIES.md](./MEMORIES.md).
- **Independent Verification:** Testing & Quality Engineer independently validates deliverables; the author agent never self-certifies quality gates.
- **Human Approval Checkpoints:** Explicit user approval is required before: (a) locking technology/architecture ADRs, (b) initializing VCS/external services, (c) installing dependencies or downloading large models, (d) destructive/irreversible operations, and (e) releases.
- **Review Standard:** Every code or config change requires verified checks, clear diff scope, adherence to SOLID OS ([standards/](./standards/README.md)), and zero unverified claims.

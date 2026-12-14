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


# Coding Standards (Technology-Agnostic)

## 1. Clean Code & Modularity
- Keep functions small, cohesive, and single-purpose with shallow nesting (prefer guard clauses and early returns).
- Separate pure domain logic (e.g., word-to-speaker merging, SRT timestamp formatting, text normalization) from I/O (filesystem, SQLite, HTTP, subprocesses, GPU inference). Pure domain functions must be testable without mocks or GPUs.
- Eliminate duplication: extract shared utilities or table-driven mappings instead of copy-pasting conditional branches.
- Enforce `ponytail` discipline: do not introduce interfaces, factories, or layers of indirection for a single concrete implementation unless required by testing boundaries (e.g., faking the ML pipeline in API tests).

## 2. SOLID Application Rules
- **Single Responsibility:** API route handlers validate and delegate; workers manage job lifecycle; pipeline stages transform data; exporters serialize formats.
- **Open/Closed:** Format exporters (`TXT`, `SRT`, `JSON`, `MD`) and ASR/diarization adapters share clean contracts so new formats or benchmarked models plug in cleanly.
- **Liskov Substitution:** Test fakes (e.g., fake ASR/diarization pipeline for API tests) must preserve the exact return types, invariants, and error semantics of real stages.
- **Interface Segregation:** Pass only needed fields/capabilities to stages and components rather than dumping global app state.
- **Dependency Inversion:** Core job orchestration and domain services depend on thin protocol/interface abstractions for model execution and persistence.

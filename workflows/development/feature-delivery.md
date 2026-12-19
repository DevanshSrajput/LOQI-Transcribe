# Workflow: Feature Delivery

**Coordinator:** Planning & Architecture Engineer
**Executors:** Design Engineer (UI/UX), Development Engineer (Implementation)
**Validator:** Testing & Quality Engineer

## Steps

1. **Scope & ADR Check**
   - Verify requirement traceability against [Initial Docs/PRD.md](../../Initial%20Docs/PRD.md) and [MEMORIES.md](../../MEMORIES.md).
   - Confirm required ADRs in [DECISIONS.md](../../DECISIONS.md) are `Accepted` (never build against undecided stack assumptions without Phase approval).
2. **Design & Contract Spec**
   - Planning & Architecture Engineer defines affected interfaces/schemas.
   - Design Engineer specifies UX states, keyboard interactions, and WCAG 2.2 AA contrast/focus behavior if UI is touched.
3. **Minimal Implementation (`ponytail` Discipline)**
   - Implement smallest cohesive change respecting [coding-standards.md](../../standards/engineering/coding-standards.md) and [security-baseline.md](../../standards/security/security-baseline.md).
   - Keep pure business logic decoupled from I/O and GPU runtime so unit tests run fast on CPU.
4. **Developer Self-Check**
   - Add/update unit tests covering edge cases and failure paths.
   - Run local checks and verify clean git status (once VCS initialized).
5. **Independent QA & Review**
   - Hand off to Testing & Quality Engineer per [quality-gates.md](../testing/quality-gates.md).
   - Run `ponytail-review` mindset check for dead code or unnecessary abstractions.
6. **Memory Sync**
   - Record any newly verified facts, constraints, or schema changes in [MEMORIES.md](../../MEMORIES.md) and [DECISIONS.md](../../DECISIONS.md).

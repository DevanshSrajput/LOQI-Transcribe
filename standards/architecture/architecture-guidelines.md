# Architecture & Interoperability Guidelines

## 1. Core Architectural Principles
1. **Control Plane vs Compute Plane Separation:** Interactive HTTP/UI processes must remain lightweight and never load heavy ML models into memory. Heavy GPU/CPU inference runs in isolated worker child processes so memory/VRAM is reclaimed cleanly on exit.
2. **Offline-First & Zero Cloud Coupling:** All fonts, assets, models, and local persistence must function with network disabled once initial model weights are cached locally.
3. **Explicit State Machines:** Long-running background jobs must use atomic database claims and explicit state transitions (`queued -> running -> done | failed | cancelled`) with crash recovery on startup.
4. **Optimistic Concurrency on Edits:** User transcript edits must carry a monotonic `revision` token to prevent silent overwrites (`409 Conflict` on stale writes).


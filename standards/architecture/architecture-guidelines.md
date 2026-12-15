# Architecture & Interoperability Guidelines

## 1. Core Architectural Principles
1. **Control Plane vs Compute Plane Separation:** Interactive HTTP/UI processes must remain lightweight and never load heavy ML models into memory. Heavy GPU/CPU inference runs in isolated worker child processes so memory/VRAM is reclaimed cleanly on exit.
2. **Offline-First & Zero Cloud Coupling:** All fonts, assets, models, and local persistence must function with network disabled once initial model weights are cached locally.
3. **Explicit State Machines:** Long-running background jobs must use atomic database claims and explicit state transitions (`queued -> running -> done | failed | cancelled`) with crash recovery on startup.
4. **Optimistic Concurrency on Edits:** User transcript edits must carry a monotonic `revision` token to prevent silent overwrites (`409 Conflict` on stale writes).

## 2. Pillar I: Integration & Interoperability Standards
- **HTTP API Contracts:**
  - Consistent base prefix (`/api`) and uniform error envelope (`{"error": {"code": "...", "message": "..."}}`).
  - Media streaming endpoints must support HTTP `Range` (`206 Partial Content`) for accurate seek playback.
  - Export endpoints must produce standards-compliant outputs (valid UTF-8, `HH:MM:SS,mmm` SRT cue timings, valid JSON schema).
- **Subprocess & External Tool Integration:**
  - Invoke `ffmpeg`, `ffprobe`, and child worker stages strictly with argument arrays (never shell string interpolation) and explicit protocol whitelists (`-protocol_whitelist file,pipe` where applicable).
- **Dependency Management:**
  - Isolate language runtimes (e.g., `uv` virtual environments, pinned lockfiles). Never install packages globally.
  - Verify licensing compatibility (`MIT`, `Apache-2.0`, `CC-BY-4.0`, `OpenRAIL`) and document attribution requirements before adopting any model or package.
- **MCP & Agent Interoperability:**
  - Agents communicate via structured handoff artifacts (`DECISIONS.md`, `MEMORIES.md`, task contracts) and use verified MCP tools (`context7` for docs) rather than guessing APIs.

## 3. Architectural Change Control
- Any change to system boundaries, storage schemas, API shapes, process models, or chosen libraries requires a corresponding ADR update in [DECISIONS.md](../../DECISIONS.md) before implementation.

## 4. Measurable Acceptance Criteria (Pillar I)
- [ ] Every external API endpoint has a documented request/response/error contract and contract test.
- [ ] Zero shell-interpolated subprocess calls across the repository.
- [ ] Application functions end-to-end with outbound internet disabled (post-model download).
- [ ] All third-party licenses and attributions documented before release.

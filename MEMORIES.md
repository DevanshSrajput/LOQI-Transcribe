# MEMORIES.md — Persistent Project Knowledge Repository

> **Purpose:** Single source of truth for project context, verified environment facts, requirements, discoveries, assumptions, and pending decisions.
> **Rule:** Strictly separate **Verified Facts**, **Assumptions**, and **Pending Decisions**. Update whenever discoveries or decisions occur.

Last Updated: `2026-12-29`

---

## 1. Project Objectives & Context (Verified from `Initial Docs/`)

- **Project Name:** Transcriber (Hindi, English, and Hinglish local-first transcriber)
- **Problem Statement ([PRD.md](./Initial%20Docs/PRD.md)):** Transcribe recorded meetings, interviews, and calls with intra-sentence Hindi–English code-switching, attributing *who* spoke, *when*, and *what*, keeping English words spelled in Latin script while running locally at zero runtime cost.
- **Primary User:** Single user on their own PC; optional LAN sharing for a small team is a future/config switch, not a v1 priority.
- **Core Constraints ([PRD.md](./Initial%20Docs/PRD.md)):**
  - Zero running cost; audio must never leave the machine.
  - Internet allowed only once during setup to download models and accept Hugging Face terms (e.g., `pyannote` community-1).
  - Target hardware: **NVIDIA RTX 3050 (6 GB VRAM)** laptop GPU.
  - Status of `Initial Docs/`: Draft 1 dated `2026-12-29`, no fixed deadline.

---


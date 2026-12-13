# TRD: technical design

Companion to PRD.md. Tables and endpoints are in Backend_Schema.md.

## Architecture

```mermaid
flowchart LR
  UI[React app] -->|HTTP| API[FastAPI]
  API --> DB[(SQLite, WAL)]
  API --> FS[data/ folder]
  W[Worker process] -->|claims jobs| DB
  W --> FS
  W -->|one child process per stage| GPU[RTX 3050]
```

The API never loads a model. The worker takes one job at a time and runs each GPU stage in a child process, so VRAM is released when that process exits. This costs a model reload per job and removes a class of out-of-memory bugs.

## Stack

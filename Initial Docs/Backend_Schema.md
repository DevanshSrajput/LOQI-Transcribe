# Backend schema

## Entities

```mermaid
erDiagram
  recordings ||--o{ jobs : has
  recordings ||--o{ speakers : has
  recordings ||--o{ segments : has
  speakers ||--o{ segments : says
  segments ||--o{ words : contains
```

## schema.sql

Times are integer milliseconds from the start of the audio. Dates are ISO 8601 text in UTC. A segment is what the UI calls a line.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;   -- set on every connection

CREATE TABLE recordings (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  original_name  TEXT NOT NULL,
  ext            TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL,
  duration_ms    INTEGER,
  language_mode  TEXT NOT NULL DEFAULT 'auto'
                 CHECK (language_mode IN ('auto','hi','en','hinglish')),
  min_speakers   INTEGER CHECK (min_speakers >= 1),
  max_speakers   INTEGER CHECK (max_speakers >= min_speakers),
  created_at     TEXT NOT NULL
);

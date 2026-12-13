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

CREATE TABLE jobs (
  id            TEXT PRIMARY KEY,
  recording_id  TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued','running','done','failed','cancelled')),
  stage         TEXT CHECK (stage IN ('prepare','transcribe','diarize','merge')),
  progress      REAL,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  attempts      INTEGER NOT NULL DEFAULT 0,
  error         TEXT,
  warning       TEXT,
  asr_model     TEXT,
  created_at    TEXT NOT NULL,
  started_at    TEXT,
  finished_at   TEXT
);
CREATE INDEX idx_jobs_queue ON jobs(status, created_at);
CREATE UNIQUE INDEX idx_jobs_active ON jobs(recording_id)
  WHERE status IN ('queued','running');

CREATE TABLE speakers (
  id            TEXT PRIMARY KEY,
  recording_id  TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  label         TEXT NOT NULL,          -- SPEAKER_00 from the model
  name          TEXT NOT NULL,          -- what the user sees
  UNIQUE (recording_id, label)
);

CREATE TABLE segments (
  id             TEXT PRIMARY KEY,
  recording_id   TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  speaker_id     TEXT NOT NULL REFERENCES speakers(id),
  start_ms       INTEGER NOT NULL,
  end_ms         INTEGER NOT NULL CHECK (end_ms >= start_ms),
  text           TEXT NOT NULL,         -- mixed script, editable
  text_roman     TEXT NOT NULL,         -- derived from text
  original_text  TEXT NOT NULL,         -- model output, never changed
  revision       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_segments_order ON segments(recording_id, start_ms);

CREATE TABLE words (
  segment_id  TEXT NOT NULL REFERENCES segments(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  start_ms    INTEGER NOT NULL,
  end_ms      INTEGER NOT NULL,
  word        TEXT NOT NULL,
  confidence  REAL,
  PRIMARY KEY (segment_id, position)
);
```

`words` holds the model output and is not rewritten on edit. It is there for line splitting later and for JSON export, which marks words as original.

## Claiming a job

```sql
UPDATE jobs SET status='running', started_at=:now, attempts=attempts+1
WHERE id = (SELECT id FROM jobs WHERE status='queued' ORDER BY created_at LIMIT 1)
RETURNING *;
```

Needs SQLite 3.35 or newer. A job that has reached 3 attempts is marked `failed` instead of being queued again.

## Files

```
data/app.db
data/media/<recording_id>/source.<ext>
data/media/<recording_id>/model.wav
data/media/<recording_id>/play.m4a
```

Deleting a recording removes the rows and then the folder. A running job must be cancelled first. Startup cleanup removes folders that have no row.

## API

All under `/api`. Errors return `{"error": {"code": "...", "message": "..."}}`.


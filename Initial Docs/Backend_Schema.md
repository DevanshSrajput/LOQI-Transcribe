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

| Method and path | Body or query | Returns |
|---|---|---|
| `POST /recordings` | multipart: `file`, `title`, `language_mode`, `min_speakers`, `max_speakers` | 201, recording with job |
| `GET /recordings` | | list with latest job and speaker count |
| `GET /recordings/{id}` | | recording with latest job (polled for progress) |
| `DELETE /recordings/{id}` | | 204, or 409 while a job is running |
| `GET /recordings/{id}/audio` | Range header | `play.m4a`, 206 |
| `GET /recordings/{id}/transcript` | | speakers and segments |
| `POST /recordings/{id}/cancel` | | 202 |
| `POST /recordings/{id}/retry` | | 202, only after `failed` or `cancelled` |
| `PATCH /segments/{id}` | `text?`, `speaker_id?`, `new_speaker?`, `revision` | segment, or 409 if revision is stale |
| `PATCH /speakers/{id}` | `name` | speaker |
| `POST /speakers/{id}/merge` | `into_id` | updated transcript |
| `GET /recordings/{id}/export` | `format=txt|srt|json|md`, `script=mixed|roman` | file download |
| `GET /health` | | GPU seen, models present, worker heartbeat age |

`speaker_id` and `into_id` must belong to the same recording, otherwise 400. The worker writes a heartbeat to `data/worker.heartbeat` for `/health`.

## Transcript response

```json
{
  "recording_id": "r_01",
  "speakers": [{"id": "s_1", "name": "Speaker 1"}],
  "segments": [
    {"id": "g_1", "speaker_id": "s_1", "start_ms": 0, "end_ms": 3800,
     "text": "हाँ तो last week का update दे दो",
     "text_roman": "haan to last week ka update de do",
     "revision": 0}
  ]
}
```

## Migrations

Use `PRAGMA user_version` and numbered `.sql` files. An ORM can wait.

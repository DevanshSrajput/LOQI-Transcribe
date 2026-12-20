CREATE TABLE IF NOT EXISTS recordings (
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

CREATE TABLE IF NOT EXISTS jobs (
  id               TEXT PRIMARY KEY,
  recording_id     TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'queued'
                   CHECK (status IN ('queued','running','done','failed','cancelled')),
  stage            TEXT CHECK (stage IN ('prepare','transcribe','diarize','merge')),
  progress         REAL,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  attempts         INTEGER NOT NULL DEFAULT 0,
  error            TEXT,
  warning          TEXT,
  asr_model        TEXT,
  created_at       TEXT NOT NULL,
  started_at       TEXT,
  finished_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_jobs_queue ON jobs(status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_active ON jobs(recording_id)
  WHERE status IN ('queued','running');

CREATE TABLE IF NOT EXISTS speakers (
  id            TEXT PRIMARY KEY,
  recording_id  TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  label         TEXT NOT NULL,
  name          TEXT NOT NULL,
  UNIQUE (recording_id, label)
);

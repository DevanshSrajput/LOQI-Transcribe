# App flow

What happens inside, from upload to export. Screen behaviour is in UI_UX_Flow.md.

## Upload to transcript

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as API
  participant D as SQLite
  participant W as Worker
  participant M as Model process

  U->>A: POST /api/recordings
  A->>A: check size and type, save file
  A->>D: insert recording and queued job
  A-->>U: 201
  W->>D: claim oldest queued job
  W->>W: prepare (ffmpeg)
  W->>M: transcribe
  M-->>W: words with times, then exits
  W->>M: diarize
  M-->>W: speaker turns, then exits
  W->>W: merge and romanize
  W->>D: save transcript, job done
  loop every 2 s until finished
    U->>A: GET /api/recordings/{id}
    A-->>U: stage and progress
  end
  U->>A: GET transcript and audio
```

## Job states

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running: worker claims
  queued --> cancelled: user cancels
  running --> done
  running --> failed: error
  running --> cancelled: user cancels
  running --> queued: restart recovery
  failed --> [*]
  cancelled --> [*]
  done --> [*]
```

Retry creates a new job for the same recording, so old errors stay visible in the table. The worker checks `cancel_requested` every second and kills the child process if set.

## Merge step

```mermaid
flowchart TD
  A[Next word] --> B{Overlaps a speaker turn?}
  B -->|Yes| C[Take turn with most overlap]
  B -->|No| D[Take nearest turn]
  C --> E{New speaker, long pause, or line too long?}
  D --> E
  E -->|Yes| F[Start new line]
  E -->|No| G[Add to current line]
```

Speakers are numbered in order of first appearance, so the first voice heard is Speaker 1.

## Editing

```mermaid
flowchart TD
  A[User changes a line] --> B[PATCH with revision]
  B --> C{Revision current?}
  C -->|No| D[409, user reloads the line]
  C -->|Yes| E[Update text, rebuild text_roman, revision + 1]
  E --> F[UI shows saved line]
```

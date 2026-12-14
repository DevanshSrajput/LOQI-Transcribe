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


# UI/UX flow

Three screens. Desktop first, usable down to tablet width.

```mermaid
flowchart LR
  L[Library] -->|Upload| U[Upload dialog]
  U -->|Start| L
  L -->|Open running job| P[Progress view]
  P -->|Done| T[Transcript editor]
  L -->|Open finished| T
  T -->|Back| L
  T -->|Export| X[Export menu]
```

## 1. Library (`/`)

A table of recordings: title, length, date, speaker count, status. "Upload" sits top right, and dropping a file anywhere on the page opens the same dialog.

```
Transcriber                                   [ Upload ]
---------------------------------------------------------
Title               Length   Speakers  Status
Client call 12 Dec  42:10    3         Done
Interview, round 1  18:05    -         Transcribing 40%
standup.m4a         07:31    -         Queued (2nd)
```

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

Empty state: "Drop an audio file here. It stays on this computer."

## 2. Upload dialog

| Field | Default |
|---|---|
| File | required |
| Title | filename without extension |
| Language | Auto (also Hindi, English, Hinglish) |
| Speakers | Detect (or give a minimum and maximum) |

The button reads "Start". A byte progress bar shows while the file copies.

## Progress view (`/r/:id` before it is done)

Four steps with the current one marked: Preparing, Transcribing, Finding speakers, Assembling. Transcribing shows a percentage taken from the audio position reached. The other steps show a spinner because I have no honest percentage for them. A Cancel button, and on failure a short reason with Retry.

## 3. Transcript editor (`/r/:id`)

```
< Library   Client call 12 Dec     [Mixed | Roman]  [Export]
--------------------------------------------------------------
Speakers: (Ravi) (Speaker 2) (Speaker 3)
--------------------------------------------------------------
00:00  Ravi        हाँ तो last week का update दे दो
00:04  Speaker 2   Deployment हो गया है, testing बाकी है
00:09  Ravi        ठीक है, Friday तक close करो
--------------------------------------------------------------
[>] 00:05 / 42:10   ~~~~~|~~~~~~~~~~~~~~~   1x
```

The player is fixed at the bottom. The playing line is highlighted and scrolled into view, unless I have scrolled away myself, in which case a "Jump to current" button appears.

### Actions

| Action | How |
|---|---|
| Play from a line | Click its timestamp |
| Edit text | Click the text, type. Saves on blur or Ctrl+Enter. Esc reverts |
| Rename speaker | Click the speaker chip, type a name, Enter. All their lines update |
| Move one line | Click the speaker name on that line, pick another or "New speaker" |
| Merge speakers | Chip menu, "Merge into...", confirm |
| Switch script | Toggle at top. Roman view is read-only, with a hint to switch back to edit |
| Export | Menu: TXT, SRT, JSON, Markdown, in the script on screen |

### Keys

| Key | Does |
|---|---|
| Space | Play or pause, when not typing |
| Left / Right | Back or forward 5 s |
| Up / Down | Previous or next line |
| Enter | Edit the selected line |

## States and messages

| Case | What shows |
|---|---|
| Saving | Small "Saving" next to the line, then nothing |
| Save failed | Line keeps my text, shows "Not saved. Retry" |
| Line edited elsewhere | "This line changed. Reload it" |
| Diarization failed | Banner: "Could not separate speakers. Transcript is complete." |
| Delete recording | Confirm dialog naming the recording, says audio and transcript are removed for good |

## Look

Light and dark. Speaker chips use colour plus the name, never colour alone. Devanagari needs extra line height, so use Noto Sans Devanagari bundled with the app (no font CDN, so it works offline). All actions reachable by keyboard.

# PRD: Hindi, English and Hinglish transcriber

Status: draft 1, 29 December 2026. No deadline.

## Problem

I have recorded meetings, interviews and calls where people move between Hindi and English inside one sentence. I want a transcript that says who spoke, when, and what, with English words spelled as English. It has to be free and run on my own PC.

## Users

Me, on my own machine. A small team may use it later over the same network, so that is a config switch and not a v1 feature.

## Scope for v1

| ID | Requirement |
|---|---|
| F1 | Upload a recorded file (mp3, wav, m4a, ogg, opus, flac, mp4, webm), up to 2 hours |
| F2 | Choose language mode: Auto, Hindi, English, Hinglish. Optionally give the number of speakers |
| F3 | See job progress by stage. Cancel or retry |
| F4 | Transcript split into lines, each with start time, end time and speaker |
| F5 | Mixed script by default (Hindi in Devanagari, English in Latin), with a Roman toggle |
| F6 | Click a line to play that audio. The current line highlights during playback |
| F7 | Edit line text |
| F8 | Rename a speaker, move a line to another speaker, or merge two speakers |
| F9 | Export TXT, SRT, JSON or Markdown, in either script |
| F10 | List past recordings and delete them, including their audio |

Merging speakers was not in our discussion. I added it because a model that splits one person into two would otherwise mean reassigning lines one by one.

## Out of scope

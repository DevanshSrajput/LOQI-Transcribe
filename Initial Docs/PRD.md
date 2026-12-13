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

Live captions, summaries, action items, search across recordings, voice identification (knowing that Speaker 1 is a particular person), splitting one line into two, translation, mobile app, cloud hosting, and user accounts. Line splitting is the first thing I would add if speaker changes often land mid-line.

## What "good enough" means

Measured on 30 minutes of my own audio that I correct by hand once. It should cover Hindi, English and Hinglish, with at least two speakers per clip.

| Measure | Target |
|---|---|
| Word error rate, English | 10% or less |
| Word error rate, Hindi and Hinglish | 20% or less |
| Diarization error rate | 15% or less |
| Line start times | 90% within 0.5 s of the hand-marked time |
| Processing time for 1 hour of audio | 20 minutes or less on an RTX 3050, 6 GB |

These are goals, not promises from any model. Revise them once after the first benchmark, then hold them.

## Constraints

Zero running cost. Audio never leaves the machine. Internet is needed once, to download models and accept the pyannote terms on Hugging Face.

## Risks

| Risk | What I do about it |
|---|---|
| English words come out in Devanagari | Benchmark several model setups and score script errors |
| Overlapping speech gets one speaker only | Accepted for v1, fix by hand |
| Noisy or phone-quality audio misses targets | Include one such clip in the test set and report it separately |
| Speaker detection needs more than 6 GB | Test in week one, before building any UI |
| Recording people without consent | Only upload audio whose speakers know it is recorded |

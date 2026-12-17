# Security Baseline Standard

> **Authoritative References:** [OWASP ASVS Cheat Sheet Index](https://cheatsheetseries.owasp.org/indexASVS.html), [OWASP Top 10 Cheat Sheet Index](https://cheatsheetseries.owasp.org/indexTop10.html)

---

## 1. Threat Model & Privacy Boundaries
- **Local-First Guarantee:** Audio files, transcripts, and SQLite databases must never be transmitted to third-party APIs or external telemetry services (`HF_HUB_OFFLINE=1` post-setup, `PYANNOTE_METRICS_ENABLED=0`).
- **Network Exposure:** Default bind address is `127.0.0.1`. Validate `Host` headers to prevent DNS rebinding attacks. If optional LAN mode is implemented later, refuse startup unless a non-empty passcode/auth mechanism is configured and warn that transport is plain HTTP.

## 2. Input, File & Subprocess Hardening
- **Upload Validation:** Enforce maximum file size (`2 GB`), maximum media duration (`2 hours` verified via `ffprobe`), and allowed container/codec list before processing.
- **Path Traversal Prevention:** Never construct filesystem paths from client-supplied filenames. Store media strictly under generated UUID/ID directories (`data/media/<recording_id>/source.<ext>`) and sanitize/allowlist extensions.
- **Safe Subprocess Execution:** Execute `ffmpeg`, `ffprobe`, and Python child processes using argument lists (`shell=False` always). Include `-protocol_whitelist file,pipe` on `ffmpeg` invocations so malicious playlists/containers cannot trigger network SSRF or arbitrary file reads.
- **XSS & Injection Prevention:**
  - Render all transcript text, speaker names, titles, and filenames as plain text (never `dangerouslySetInnerHTML` or unescaped HTML).
  - Use parameterized SQL queries (`?` / `:named`) exclusively; never concatenate variables into SQL strings.

## 3. Secrets & Credential Hygiene
- Store Hugging Face tokens (`HF_TOKEN`) and any future passcodes strictly in untracked `.env` files or OS credential stores.
- Maintain `.config/env.example` with placeholder values only.
- Run automated secret scanning before merges and releases.

## 4. Supply Chain & Static Security Gates
- Pin dependency versions via lockfiles (`uv.lock`, `package-lock.json` once initialized).
- Pin exact revisions/commits for third-party community-converted models or Hugging Face previews.
- Run dependency vulnerability scanning and SAST on every PR and release (see [cicd-and-quality-gates.md](../production-readiness/cicd-and-quality-gates.md)).

## 5. Measurable Acceptance Criteria
- [ ] Zero secrets detected in repository history or working tree.
- [ ] Zero high/critical findings from dependency audit and SAST tools.
- [ ] Verified path-traversal, oversized-upload, invalid-Host-header, and XSS regression tests pass.
- [ ] Verified outbound network isolation during transcription (`HF_HUB_OFFLINE=1`).

# Security Baseline Standard

> **Authoritative References:** [OWASP ASVS Cheat Sheet Index](https://cheatsheetseries.owasp.org/indexASVS.html), [OWASP Top 10 Cheat Sheet Index](https://cheatsheetseries.owasp.org/indexTop10.html)

---

## 1. Threat Model & Privacy Boundaries
- **Local-First Guarantee:** Audio files, transcripts, and SQLite databases must never be transmitted to third-party APIs or external telemetry services (`HF_HUB_OFFLINE=1` post-setup, `PYANNOTE_METRICS_ENABLED=0`).
- **Network Exposure:** Default bind address is `127.0.0.1`. Validate `Host` headers to prevent DNS rebinding attacks. If optional LAN mode is implemented later, refuse startup unless a non-empty passcode/auth mechanism is configured and warn that transport is plain HTTP.


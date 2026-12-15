# WCAG 2.2 Level AA Accessibility Standard

> **Authoritative Reference:** [W3C WCAG 2.2 Recommendation](https://www.w3.org/TR/WCAG22/)

All user-facing web interfaces and interactive components in **Transcriber** must meet **WCAG 2.2 Level AA** criteria.

---

## 1. Core WCAG 2.2 AA Requirements

### Perceivable
- **Text Alternatives (1.1.1):** All icon-only controls (play/pause, export, delete, merge, upload dropzone) must have descriptive `aria-label` or visually hidden text.
- **Info & Relationships (1.3.1):** Use semantic HTML landmarks (`<header>`, `<main>`, `<table>`, `<button>`, `<dialog>`), explicit `<label>` elements on all form controls, and proper heading hierarchy.
- **Use of Color (1.4.1):** Never convey speaker identity, job status, or validation errors by color alone. Speaker chips must always pair color with the speaker's text name; status badges must pair color with status text/icons.
- **Contrast Minimum (1.4.3) & Non-Text Contrast (1.4.11):**
  - Normal text contrast `>= 4.5:1`; large text (`>= 18pt` or `>= 14pt bold`) `>= 3.0:1` in both **light and dark** themes.
  - Interactive UI borders, focus rings, waveform controls, and status indicators `>= 3.0:1`.
- **Reflow & Resize (1.4.4, 1.4.10):** Usable down to tablet width without horizontal scrolling or clipped controls at 200% zoom.

### Operable
- **Keyboard Accessible (2.1.1, 2.1.2):** Every action (upload, cancel/retry, play/pause, seek, edit line, rename/move/merge speaker, toggle Mixed/Roman script, export, delete) must be 100% operable by keyboard with zero keyboard traps.
- **Shortcut Safety (2.1.4):** Single-key shortcuts (`Space`, `Enter`, arrow keys) must be disabled automatically whenever focus is inside text inputs, textareas, inline editors, or modal text fields.
- **Focus Not Obscured & Appearance (2.4.11, 2.4.7):** Sticky bottom audio player and headers must never cover the currently focused transcript line; all focusable elements must display a clear `:focus-visible` indicator.
- **Target Size Minimum (2.5.8):** Interactive hit targets (buttons, timestamps, speaker chips) must be at least `24x24 CSS px` (aim for `36–44 px` for primary controls).

### Understandable & Robust
- **Language Attributes (3.1.1, 3.1.2):** Set document `lang` and appropriate script/language metadata where mixed Devanagari and Latin content appear; bundle **Noto Sans Devanagari** locally (no external font CDN) with generous line-height so Devanagari matras/conjuncts never clip.
- **Error Identification & Confirmation (3.3.1, 3.3.4):** Inline save failures (`Not saved. Retry`), stale revision conflicts (`409`), and destructive delete confirmations must use accessible status/alert regions (`role="status"`, `role="alert"`, modal focus management) and require explicit confirmation naming the recording before deletion.
- **Status Messages (4.1.3):** Progress updates, auto-save feedback (`Saving`), and warning banners (e.g., diarization fallback) must announce politely via ARIA live regions without stealing focus.

---

## 2. Verification Checklist (Mandatory Before Release)
- [ ] Full keyboard-only walkthrough of Library -> Upload -> Progress -> Transcript Editor -> Export -> Delete.
- [ ] Automated accessibility audit via Chrome DevTools / `a11y-debugging` (axe/Lighthouse a11y checks) with zero critical/serious violations.
- [ ] Contrast verified in both Light and Dark themes.
- [ ] Sticky player does not obscure focused lines when tabbing or navigating with `Up`/`Down`.
- [ ] Mixed Devanagari + Latin text renders cleanly offline with zero clipped ascenders/descenders.

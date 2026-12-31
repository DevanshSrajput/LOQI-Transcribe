---
name: cinema-motion-studio
description: All-in-one motion-graphics and video production studio combining blog-to-reel (10 styles, 3D/wipe/blur/iris/shutter/paper transitions, 42 MIT Lottie icons), Barty-Bart/motion-graphics (product demos, high-energy promos, one-take ball stories, continuous B-roll cutaways, CC0 sound-effects pass), charlie947/motion-graphics-skills (Vox documentaries, 3D Three.js title sequences, 16 motion-effect recipes, Apple launch films, animated charts), and Impeccable craft standards (WCAG AA contrast, typography hierarchy, purposeful motion). Use whenever the user asks to create any reel, explainer video, 3D opener, product demo, Vox documentary, motion graphic, B-roll, or sound design pass.
---

# Cinema Motion Studio

One unified skill for producing studio-grade, non-generic videos in code — from rapid 9:16 blog-to-reel explainers to custom 60fps Three.js / B-Roll / Vox / Apple-style films with motion blur and mastered sound.

**Golden Rule:** Never settle for basic fades or generic templates. If the first 3 seconds would not stop your own thumb, rebuild them before building the rest. Never invent facts, customer counts, dates, or quotes.

---

## Route the Request

Pick the right production track based on what the user gives you:

| User Input / Goal | Track | Reference & Tools |
|---|---|---|
| Blog, article, newsletter, listicle, or fast 9:16 Reel/Short (with or without voiceover MP3) | **Track A: Scripted 9:16 Reel Engine** | `scripts/build.py` + `scripts/render.py` + `scripts/sync.py` + `references/schema.md` |
| Product launch, SaaS demo, hype promo, one-take story, 3D Three.js title sequence, Vox documentary, Apple notch launch, B-roll cutaways, or custom animated chart | **Track B: Bespoke `seek(t)` Cinema Film** | `references/explainer-*.md`, `vox-explainer.md`, `title-sequence-3d.md`, `motion-effects.md`, `apple-launch-film.md`, `animated-chart.md` + `assets/motion-kit.js` + `scripts/render_custom.mjs` |
| Adding real sound effects & beat-synced music to any exported MP4 | **Track C: Measured Sound Pass** | `scripts/sound_pass.py` + `sfx/manifest.json` + `references/sound-effects.md` |

Every track MUST obey the design quality floor in `references/craft-floor.md`, `references/colorize.md`, `references/typeset.md`, and `references/animate.md`.

---

## Track A: Scripted 9:16 Reel Engine (`blog-to-reel` Upgraded)

Use when turning a blog, topic, or article into a 30–60 s vertical video with animated data visuals, Lottie icons, word-highlight captions, and optional ElevenLabs voiceover sync.

1. **Choose a design style & customisations** (set in `project.json` or CLI flags on `scripts/build.py` — never stay stuck on one style):
   - `broll-explainer` *(default)*: Warm studio `#E9E7E2`, floating morphing cards, blur-morph entrances, live macOS vector cursor, `zoom-blur` / `iris-circle` transitions.
   - `vox-explainer`: Documentary paper `#FBF7EE`, yellow highlighter sweeps behind headlines, halftone dots, stepped motion on twos, `paper-slide` / `shutter-slats`.
   - `3d-cinematic`: Midnight `#07090F`, 3D perspective receding floor grid, tilted `rotateX`/`rotateY` depth cards, `3d-flip` / `zoom-blur`.
   - `paper-cut`: Tactile kraft cardstock `#F4EDE2`, terracotta & forest palette, cutout shadows, `paper-pop` spring settle.
   - `explainer-clean`: Light `#F7F7F8` + cobalt `#2E6BFF`, camera push-in, live cursor.
   - `high-energy-hype`: Bone `#EDEBE4` & ink `#0B0B10` + vermilion `#FF4F1A`, HUD viewfinder brackets, flood wipes & shutter slats.
   - `engaging-dark`: Obsidian dot-grid `#121216` + azure `#0A84FF`, critically damped station glide.
   - `kinetic-blueprint`: Navy drafting grid `#0A1E3D` + cyan `#38BDF8`, 3D depth cards.
   - `minimal-mono`: Stark Swiss monochrome `#FAFAFA` / `#0D0D0D` + crimson `#E11D48`.
   - `editorial-teal`: Mint & deep teal data-journalism (`DM Serif Display`).

   Customisations: `--transition` (`auto`, `mixed`, `3d-flip`, `zoom-blur`, `wipe-flood`, `shutter-slats`, `iris-circle`, `paper-slide`), `--pacing` (`calm`, `standard`, `snappy`), `--captions` (`kinetic`, `pill`, `subtle`, `off`), `--texture` (`auto`, `clean`, `dots`, `grid`, `paper`), `--icons` (`lottie` [42 MIT icons], `static`, `minimal`).

2. **Plan & verify**:
   - Pick 6–12 scenes (`hook` → `stats`/`bars`/`chart`/`stack`/`table`/`cards`/`split` → `end`). Recompute every number; never invent figures.
   - Write natural spoken `line` text (~2.3 words/s, numbers spelled out, **zero em dashes or en dashes**).
   - Pick topic-appropriate MIT Lottie icons (`trendingUp`, `dollarSign`, `shield`, `barChart2`, `pieChart`, `zap`, `award`, `target`, `globe`, `cpu`, `bookOpen`, `calendar`, `lock`, `users`, `activity`, `alertTriangle`, etc.). See `references/schema.md`.
3. **Build, check overlaps, and render**:
   ```bash
   python3 scripts/build.py project.json --script
   python3 scripts/build.py project.json -o video.html --style vox-explainer --transition mixed
   python3 scripts/render.py video.html --check   # must print OVERLAPS: none
   python3 scripts/render.py video.html -o reel.mp4
   ```
   When the user later supplies a voiceover MP3:
   ```bash
   python3 scripts/sync.py project.json voice.mp3 -o video.html --render final.mp4
   ```

---

## Track B: Bespoke `seek(t)` Cinema & 3D Films

Use when the user wants a custom flagship film (product demo, 3D Three.js opener, Vox documentary, B-roll continuous morph, Apple launch film, or looping motion graphic) rather than a template reel.

1. **Load the matching reference before coding**:
   - Clean SaaS product demo (45–90 s, camera pushes into real rebuilt UI): `references/explainer-default.md`
   - High-energy hype promo (12–20 s, 128 BPM, shape-carried floods, HUD, signature 3D/particle visual): `references/explainer-high-energy.md`
   - Continuous one-take hero-ball story (10–30 s loop, stations & physics): `references/explainer-engaging.md`
   - Continuous one-shape B-roll cutaways (`assets/motion-kit.js`): `references/motion-broll.md` + `references/broll-engine-api.md`
   - Vox documentary (torn paper, stepped motion on twos, highlighter sweeps): `references/vox-explainer.md`
   - 3D Three.js title sequence (lit wet street / stage, dolly camera, bloom): `references/title-sequence-3d.md`
   - Apple Mac-notch launch film: `references/apple-launch-film.md`
   - Looping animated chart (bars → line, 1080×1350): `references/animated-chart.md`
   - 16 UI/data/type/3D micro-recipes (Dashboard Zoom, Spring Stack, Masked Type, Perspective Shift, Glass Focus, Flowing Paths): `references/motion-effects.md`

2. **Mandatory technical contract for bespoke compositions**:
   - Self-contained HTML exposing `window.VIDEO = { w, h, duration }` and pure `window.seek(t)`.
   - Zero CSS transitions, zero `setTimeout`, zero `Math.random()` at render time (use seeded PRNG).
   - Anything with history (lagging camera, springs) is baked at load or computed via closed-form spring/track functions (`assets/motion-kit.js`).
   - Support `?render` query param (exact `w × h`, no preview chrome).
   - Embed fonts as base64 `@font-face` (never rely on fallback system fonts silently).
   - Include `window.buildAudio(ctx)` for WebAudio soundtrack/SFX OR run Track C afterwards.

3. **Visual QA & 60fps Motion-Blur Render**:
   ```bash
   node scripts/render_custom.mjs film.html check.png --stills 0.5,2.0,4.5,7.0
   ```
   Inspect `check.png` visually for clipped text, overlaps, off-brand palettes, or dead frames, fix them, then render draft (`30 1 4`) and final (`60 4 8`):
   ```bash
   node scripts/render_custom.mjs film.html draft.mp4 30 1 4
   node scripts/render_custom.mjs film.html final.mp4 60 4 8
   ```

---

## Track C: Measured Sound Design Pass

Never ship cheap sine-wave beeps or silent motion-graphics MP4s when real recorded audio fits:
- Read `references/sound-effects.md` first.
- Bundled **CC0 default kit** lives in `sfx/kit/` (`whoosh.ogg`, `click.ogg`, `pop.ogg`, `riser.ogg`, `impact.ogg`, `tick.ogg`) with full catalog in `sfx/manifest.json` and licenses in `sfx/LICENSES.md`.
- Write `cues.json` aligned to scene cuts, reveals, and UI clicks, then run:
  ```bash
  python3 scripts/sound_pass.py --video silent.mp4 --cues cues.json --music track.mp3 --manifest sfx/manifest.json --out sound_out
  ```
- Verifies beat alignment against `<120 Hz` kicks, mixes to `-16 LUFS` / `< -4 dBFS`, and outputs waveform proof plots + 5 check timestamps.

---

## Design Craft Floor (`Impeccable`)

Before shipping any video or HTML UI:
- Check `references/craft-floor.md`, `references/colorize.md`, `references/typeset.md`, and `references/animate.md`.
- Contrast: body text `>= 4.5:1`, large headings & controls `>= 3:1`. On dark or colored surfaces, derive muted ink from that hue, never washed-out gray.
- No generic AI tells: no gradient text, no one-sided accent bars, no bounce easing on corporate/clean demos, no emoji icons (use the 42 MIT Lottie icons in `assets/lottie-icons.json` or crisp matched SVG paths).
- Honoring `prefers-reduced-motion` is mandatory for interactive web previews.

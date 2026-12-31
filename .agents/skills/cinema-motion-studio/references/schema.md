# project.json

```json
{
  "title": "Video title",
  "style": "broll-explainer",
  "transition": "auto",
  "pacing": "standard",
  "captionStyle": "kinetic",
  "bgTexture": "auto",
  "iconMode": "lottie",
  "total": 60,
  "scenes": [ ... ]
}
```

## Top-level style & customisations (all optional)
- `style`:
  - `"broll-explainer"` (default) — Warm studio `#E9E7E2`, morphing white cards, blur-swaps & live vector cursor (`motion-broll`)
  - `"vox-explainer"` — Documentary paper `#FBF7EE`, yellow highlighter sweeps, halftone grain & stepped motion (`vox-explainer`)
  - `"3d-cinematic"` — Midnight `#07090F`, 3D perspective floor grid, tilted depth cards & 3D flips (`title-sequence-3d`)
  - `"explainer-clean"` — Light studio `#F7F7F8` + cobalt `#2E6BFF` (`explainer-default`)
  - `"paper-cut"` — Tactile kraft cardstock `#F4EDE2` + terracotta `#C85232` & forest `#255E4B`, layered shadows
  - `"high-energy-hype"` — Bone `#EDEBE4` & dark ink `#0B0B10` + vermilion `#FF4F1A`, HUD viewfinder (`explainer-high-energy`)
  - `"engaging-dark"` — Obsidian dot-grid `#121216` + azure `#0A84FF` (`explainer-engaging`)
  - `"kinetic-blueprint"` — Architectural navy grid `#0A1E3D` + cyan `#38BDF8`
  - `"minimal-mono"` — Swiss monochrome `#FAFAFA` / `#0D0D0D` + crimson `#E11D48`
  - `"editorial-teal"` — Mint & deep teal data-journalism (`DM Serif Display` + `Manrope`)
- `transition`: `"auto"` (style's dual-transition signature) | `"mixed"` (cycles all 6) | `"3d-flip"` | `"zoom-blur"` | `"wipe-flood"` | `"shutter-slats"` | `"iris-circle"` | `"paper-slide"`
- `pacing`: `"calm"` (2.0 wps) | `"standard"` (2.3 wps, default) | `"snappy"` (2.7 wps)
- `captionStyle`: `"kinetic"` (word-pop, default) | `"pill"` (contrast pill) | `"subtle"` | `"off"`
- `bgTexture`: `"auto"` (style default) | `"clean"` | `"dots"` | `"grid"` | `"paper"`
- `iconMode`: `"lottie"` (42 animated MIT Lottie icons, default) | `"static"` | `"minimal"`

Every scene: `type`, `id`, `line` (voice line), optional `bg` (`"mint"` for soft tint surface or `"dark"` for dark contrast scene), optional `duration` (seconds; omit to auto-fit).

Number fields: `{"n":26,"f":"₹#L"}` counts up to `n`, `#` in `f` is replaced by the number. `fmt`: `int` (default, Indian grouping), `cr2` (n/100 with 2 decimals, e.g. 320 shows 3.20), `dec1` (n/10 with 1 decimal, e.g. 76 shows 7.6). Colour roles `c`: `p` primary accent, `d` dark/ink, `o` cost/warning accent, `dd` deep secondary.

Art (Lottie, animated):
- Classic scenes: `couple`, `house`, `jar`, `key`, `box` (`house` and `jar` show flying coins in `stats` and `bars`).
- Or any extended Lottie icon name below in `hook` / `stats`.

Icons (all rendered as animated MIT Lottie icons when `iconMode` is `"lottie"`):
- Classic aliases: `pin`, `truck`, `piggy`, `case`, `family`, `wallet`, `scale`, `home`, `clock`, `shield`, `trend`, `coins`, `heart`, `check`, `star`
- Extended MIT Lottie icons: `activity`, `alertTriangle`, `award`, `barChart`, `barChart2`, `bookOpen`, `box`, `briefcase`, `calendar`, `checkCircle`, `checkmark`, `clock`, `code`, `cpu`, `creditCard`, `database`, `dollarSign`, `fileText`, `film`, `globe`, `heart`, `home`, `info`, `key`, `layers`, `lock`, `mapPin`, `messageCircle`, `percent`, `pieChart`, `pocket`, `shield`, `shoppingBag`, `star`, `target`, `terminal`, `trendingDown`, `trendingUp`, `truck`, `user`, `users`, `zap`.

## Scene types
- **hook**: `title`, `subtitle`, `tagline`, `art`.
- **stats**: `heading`, `art`, `rows:[{n,f,label,c}]` (small counters), `hero:{n,f,label,c}` (big counter), `foot`, `compare:[{label,value,c}]`.
- **bars**: `heading`, `bars:[{label,n,f,c}]` (heights scale to the largest), `callout:{n,f,label}`, `art`, `foot`.
- **chart**: line chart with axes. `heading`, `sub`, `years`, `flat:{value,label}`, `curve:{start,growth,label_start,label_end}` or `{values:[...],...}`, `unit` (`lakh` for lakh ticks), `cur` (default ₹), `y_title`, `x_title`, `x_ticks`, `foot`. The gap between the lines is shaded and labelled automatically.
- **stack**: `heading`, `columns:[{title,n,f,fmt,c,sub,parts:[{label,pct,c}]}]` (parts make a stacked bar), `diff` (big highlight), `foot`.
- **table**: `heading`, `hero:{n,f,fmt,label}`, `head:[...]`, `rows:[[...]]`, `highlight` (row index).
- **cards**: `heading`, `variant` (`rent` primary surface, `buy` dark contrast, `care` warning/cost surface), `rows:[{icon,q,a}]` (situation, advice), `reveal:[first spoken word per row]`. Max 3 rows.
- **split**: two cards. `heading`, `left`/`right:{title,icon,items:[3 short],style:"dark"|""}`, `foot`.
- **end**: `title`, `subtitle`, `footer`.

## Limits that keep the layout overlap free
Headings under 30 characters, card text under 60 characters, 3 items per card, at most 5 table rows, one idea per scene. If `render.py --check` reports an overlap, shorten text first.

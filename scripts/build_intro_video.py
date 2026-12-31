"""Build self-contained 16:9 LOQI Transcribe SaaS HTML video with embedded assets."""

from __future__ import annotations

import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "scripts" / "intro_video_template.html"

SG_DIR = ROOT / "frontend" / "node_modules" / "@fontsource" / "schibsted-grotesk" / "files"
DEVA_DIR = ROOT / "frontend" / "node_modules" / "@fontsource" / "noto-sans-devanagari" / "files"
SFX_DIR = ROOT / ".agents" / "skills" / "cinema-motion-studio" / "sfx"


def b64_file(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Missing required embedded asset: {path}")
    return base64.b64encode(path.read_bytes()).decode("ascii")


def build() -> list[Path]:
    html = TEMPLATE.read_text(encoding="utf-8")

    replacements = {
        "{{FONT_SG_400}}": b64_file(SG_DIR / "schibsted-grotesk-latin-400-normal.woff2"),
        "{{FONT_SG_500}}": b64_file(SG_DIR / "schibsted-grotesk-latin-500-normal.woff2"),
        "{{FONT_SG_600}}": b64_file(SG_DIR / "schibsted-grotesk-latin-600-normal.woff2"),
        "{{FONT_SG_700}}": b64_file(SG_DIR / "schibsted-grotesk-latin-700-normal.woff2"),
        "{{FONT_DEVA_400}}": b64_file(
            DEVA_DIR / "noto-sans-devanagari-devanagari-400-normal.woff2"
        ),
        "{{FONT_DEVA_600}}": b64_file(
            DEVA_DIR / "noto-sans-devanagari-devanagari-600-normal.woff2"
        ),
        "{{SFX_WHOOSH}}": b64_file(SFX_DIR / "kit" / "whoosh.ogg"),
        "{{SFX_CLICK}}": b64_file(SFX_DIR / "kit" / "click.ogg"),
        "{{SFX_POP}}": b64_file(SFX_DIR / "kit" / "pop.ogg"),
        "{{SFX_RISER}}": b64_file(SFX_DIR / "kit" / "riser.ogg"),
        "{{SFX_IMPACT}}": b64_file(SFX_DIR / "kit" / "impact.ogg"),
        "{{SFX_TICK}}": b64_file(SFX_DIR / "kit" / "tick.ogg"),
        "{{SFX_DING}}": b64_file(SFX_DIR / "ding" / "kenney-interface-glass-001.ogg"),
        "{{SFX_TYPING}}": b64_file(SFX_DIR / "typing" / "fs-416777-digital-typing-wav.ogg"),
    }

    for token, payload in replacements.items():
        if token not in html:
            raise ValueError(f"Template placeholder missing: {token}")
        html = html.replace(token, payload)

    if "{{" in html:
        raise ValueError("Unresolved placeholder tokens remain in built HTML.")

    outputs = [
        ROOT / "docs" / "loqi-transcribe-intro.html",
        ROOT / "frontend" / "public" / "intro-video.html",
    ]
    for out in outputs:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html, encoding="utf-8")
    return outputs


if __name__ == "__main__":
    written = build()
    for path in written:
        print(f"BUILT {path} ({path.stat().st_size} bytes)")

"""Generate multi-size logo.ico matching logo.svg using Pillow."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw


def build_logo_ico(out_path: Path) -> None:
    """Render high-res squircle + #1D4ED8 Q-bubble mark and save multi-size ICO."""
    size = 960
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # White rounded squircle matching logo.svg (rx=220 on 960x960)
    draw.rounded_rectangle([(0, 0), (size - 1, size - 1)], radius=220, fill=(255, 255, 255, 255))

    # Outer blue circle (center ~469,469, radius 287) + speech-bubble tail to (763, 826)
    blue = (29, 78, 216, 255)  # #1D4ED8
    cx, cy, r_outer, r_inner = 469, 469, 287, 174
    draw.ellipse(
        [(cx - r_outer, cy - r_outer), (cx + r_outer, cy + r_outer)],
        fill=blue,
    )
    draw.polygon([(719, 566), (763, 826), (521, 705)], fill=blue)

    # Inner cutout (white)
    draw.ellipse(
        [(cx - r_inner, cy - r_inner), (cx + r_inner, cy + r_inner)],
        fill=(255, 255, 255, 255),
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(
        out_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )


if __name__ == "__main__":
    build_logo_ico(Path(__file__).resolve().parent / "logo.ico")

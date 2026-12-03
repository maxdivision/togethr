#!/usr/bin/env python3
"""
Draws every launcher asset from one mark, so they cannot drift apart.

The mark is two rings that overlap: the pair, and the one day they share. It is the same gold as
the wax seal and the streak emblem, on the same near-black the app runs on.

Run from the repository root:  python3 scripts/make-icons.py

Needs Pillow and NumPy; it writes only into assets/.
"""
from __future__ import annotations

import os
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), "assets")

BG = (14, 14, 16)
GOLD_LIGHT = (241, 217, 168)   # #F1D9A8, the highlight on the wax seal
GOLD_DEEP = (169, 134, 72)     # #A98648, its shadow
GOLD = (229, 193, 133)         # #E5C185

# One shape, three numbers: ring radius, stroke, and how far each centre sits from the middle.
# Every asset uses the same ratios, so the mark is identical at every size.
STROKE_RATIO = 0.215
OFFSET_RATIO = 0.556
SS = 4  # supersampling; thin gold on near-black shows every jagged pixel otherwise


def _disk(size: int, cx: float, cy: float, r: float) -> Image.Image:
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return m


def mark_mask(size: int, radius: float) -> tuple[Image.Image, Image.Image]:
    """Returns (rings, lens) masks at `size`, antialiased. `lens` is where the two rings overlap."""
    s = size * SS
    r = radius * SS
    stroke = max(2.0, r * STROKE_RATIO)
    off = r * OFFSET_RATIO
    c = s / 2

    rings = Image.new("L", (s, s), 0)
    d = ImageDraw.Draw(rings)
    for cx in (c - off, c + off):
        d.ellipse([cx - r, c - r, cx + r, c + r], outline=255, width=int(round(stroke)))

    left = _disk(s, c - off, c, r)
    right = _disk(s, c + off, c, r)
    lens = Image.fromarray(
        (np.asarray(left, dtype=np.uint16) * np.asarray(right, dtype=np.uint16) // 255).astype(np.uint8)
    )

    resample = Image.LANCZOS
    return rings.resize((size, size), resample), lens.resize((size, size), resample)


def gold_sheet(size: int) -> Image.Image:
    """A diagonal light-to-deep gold, the way the wax seal catches light."""
    y, x = np.mgrid[0:size, 0:size]
    t = ((x + y) / (2 * (size - 1))).astype(np.float32)
    a = np.array(GOLD_LIGHT, dtype=np.float32)
    b = np.array(GOLD_DEEP, dtype=np.float32)
    rgb = a[None, None, :] * (1 - t)[..., None] + b[None, None, :] * t[..., None]
    return Image.fromarray(rgb.astype(np.uint8), "RGB")


def glow(size: int, strength: float = 0.13) -> Image.Image:
    """The breath of gold the app draws behind everything, so the icon shares its light."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    cx, cy = size / 2, size * 0.42
    d = np.sqrt(((x - cx) / (size * 0.62)) ** 2 + ((y - cy) / (size * 0.52)) ** 2)
    a = np.clip(1 - d, 0, 1) ** 2 * strength
    layer = np.zeros((size, size, 4), dtype=np.float32)
    layer[..., :3] = np.array(GOLD, dtype=np.float32)
    layer[..., 3] = a * 255
    return Image.fromarray(layer.astype(np.uint8), "RGBA")


def rings_layer(size: int, radius: float, colour: Image.Image | tuple, lens_alpha: int) -> Image.Image:
    """The mark alone, on transparency."""
    rings, lens = mark_mask(size, radius)
    sheet = colour if isinstance(colour, Image.Image) else Image.new("RGB", (size, size), colour)

    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if lens_alpha:
        fill = sheet.convert("RGBA")
        fill.putalpha(lens.point(lambda v: v * lens_alpha // 255))
        out = Image.alpha_composite(out, fill)

    body = sheet.convert("RGBA")
    body.putalpha(rings)
    return Image.alpha_composite(out, body)


def save(img: Image.Image, name: str, mode: str = "RGBA") -> None:
    path = os.path.join(ASSETS, name)
    img.convert(mode).save(path)
    print(f"  {name}  {img.size[0]}x{img.size[1]}  {mode}")


def main() -> None:
    print("writing assets/")

    # iOS and the store: full bleed, no transparency.
    size = 1024
    base = Image.new("RGBA", (size, size), BG + (255,))
    base = Image.alpha_composite(base, glow(size))
    base = Image.alpha_composite(base, rings_layer(size, size * 0.229, gold_sheet(size), 46))
    save(base, "icon.png", "RGB")
    save(base.resize((48, 48), Image.LANCZOS), "favicon.png")

    # Android adaptive: background and foreground are separate layers, and the launcher may crop to
    # a circle of 2/3 the canvas, so the mark has to sit inside that circle.
    bg = Image.new("RGBA", (512, 512), BG + (255,))
    save(Image.alpha_composite(bg, glow(512, 0.16)), "android-icon-background.png")
    save(rings_layer(512, 96, gold_sheet(512), 46), "android-icon-foreground.png")

    # Themed icons are a silhouette: one flat colour, shape carries everything.
    save(rings_layer(432, 81, (255, 255, 255), 64), "android-icon-monochrome.png")

    # The splash sits on the app's own background, so it ships without one.
    save(rings_layer(1024, 250, gold_sheet(1024), 46), "splash-icon.png")


if __name__ == "__main__":
    main()

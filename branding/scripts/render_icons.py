"""Regenerate the shipped app / PWA / favicon PNGs from the brand mark.

The mark is the MaterialCommunityIcons "volleyball" glyph — the same outline the
app draws live via <LogoMark /> (see frontend/src/components/ui.js). Rendering the
icons straight from the font is what keeps the logo on screen, the launcher icon,
and the browser tab from drifting apart.

    pip install fonttools pillow numpy
    python branding/scripts/render_icons.py

Writes into frontend/assets/. The SVG assets in branding/logo/ carry the same
outline as a path and are maintained by hand.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
TTF = (
    ROOT / "frontend/node_modules/@expo/vector-icons/build/vendor"
    "/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf"
)
OUT = ROOT / "frontend/assets"
CODEPOINT = 0xF09B4  # MaterialCommunityIcons "volleyball"

# Brand geometry — mirrored in branding/BRANDING.md §2 and branding/logo/*.svg.
EMBER_STOPS = [(0.0, (0xFF, 0x8A, 0x4D)), (0.55, (0xFF, 0x5C, 0x35)), (1.0, (0xEE, 0x4A, 0x1A))]
INK = (0x0A, 0x0E, 0x17)
RADIUS_RATIO = 224 / 1024  # tile corner radius
GLYPH_RATIO = 0.52  # mark width as a share of the tile
SUPERSAMPLE = 4

TARGETS = {
    "icon.png": 1024,
    "adaptive-icon.png": 1024,
    "pwa-512.png": 512,
    "pwa-192.png": 192,
    "apple-touch-icon.png": 180,
    "favicon.png": 48,
}


class FlattenPen(BasePen):
    """Collect a glyph's outlines as flat polygons in font units (y-up)."""

    STEPS = 48

    def __init__(self, glyph_set):
        super().__init__(glyph_set)
        self.contours = []
        self._cur = None

    def _moveTo(self, pt):
        self._cur = [pt]
        self.contours.append(self._cur)

    def _lineTo(self, pt):
        self._cur.append(pt)

    def _qCurveToOne(self, c, pt):
        x0, y0 = self._cur[-1]
        for i in range(1, self.STEPS + 1):
            t = i / self.STEPS
            u = 1 - t
            self._cur.append(
                (u * u * x0 + 2 * u * t * c[0] + t * t * pt[0],
                 u * u * y0 + 2 * u * t * c[1] + t * t * pt[1])
            )

    def _curveToOne(self, c1, c2, pt):
        x0, y0 = self._cur[-1]
        for i in range(1, self.STEPS + 1):
            t = i / self.STEPS
            u = 1 - t
            self._cur.append(
                (u**3 * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t**3 * pt[0],
                 u**3 * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t**3 * pt[1])
            )

    def _closePath(self):
        self._cur = None


def load_mark():
    font = TTFont(TTF)
    glyphs = font.getGlyphSet()
    name = font.getBestCmap()[CODEPOINT]
    bounds = BoundsPen(glyphs)
    glyphs[name].draw(bounds)
    pen = FlattenPen(glyphs)
    glyphs[name].draw(pen)
    return pen.contours, bounds.bounds


CONTOURS, BOUNDS = load_mark()


def mark_mask(size, width):
    """Filled mark, `width` px wide, centred in a `size` px square."""
    xmin, ymin, xmax, ymax = BOUNDS
    scale = width / max(xmax - xmin, ymax - ymin)
    ox = (size - (xmax - xmin) * scale) / 2 - xmin * scale
    oy = (size - (ymax - ymin) * scale) / 2 + ymin * scale
    # Contours alternate direction, so XOR-ing them gives the even-odd fill —
    # which for this glyph matches the font's nonzero winding.
    out = np.zeros((size, size), dtype=bool)
    for contour in CONTOURS:
        layer = Image.new("1", (size, size), 0)
        ImageDraw.Draw(layer).polygon(
            [(x * scale + ox, size - (y * scale + oy)) for x, y in contour], fill=1
        )
        out ^= np.array(layer, dtype=bool)
    return out


def ember(size, start, end):
    """Linear ember gradient across the tile."""
    ax, ay = end[0] - start[0], end[1] - start[1]
    xs = np.arange(size)[None, :] + 0.5
    ys = np.arange(size)[:, None] + 0.5
    t = np.clip(((xs - start[0]) * ax + (ys - start[1]) * ay) / (ax * ax + ay * ay), 0, 1)
    rgb = np.zeros((size, size, 3))
    for (t0, c0), (t1, c1) in zip(EMBER_STOPS, EMBER_STOPS[1:]):
        seg = (t >= t0) & (t <= t1)
        k = (t - t0) / (t1 - t0)
        for ch in range(3):
            rgb[..., ch] = np.where(seg, c0[ch] + (c1[ch] - c0[ch]) * k, rgb[..., ch])
    return rgb


def tile(size):
    big = size * SUPERSAMPLE
    rgb = ember(big, (0.137 * big, 0.088 * big), (0.879 * big, 0.938 * big))
    mask = mark_mask(big, GLYPH_RATIO * big)
    for ch in range(3):
        rgb[..., ch] = np.where(mask, INK[ch], rgb[..., ch])

    corners = Image.new("L", (big, big), 0)
    ImageDraw.Draw(corners).rounded_rectangle(
        [0, 0, big - 1, big - 1], radius=RADIUS_RATIO * big, fill=255
    )
    stacked = np.dstack([rgb.astype(np.uint8), np.array(corners)])
    return Image.fromarray(stacked, "RGBA").resize((size, size), Image.LANCZOS)


def main():
    if not TTF.exists():
        sys.exit(f"font not found: {TTF}\nrun `npm install` in frontend/ first")
    for name, size in TARGETS.items():
        tile(size).save(OUT / name)
        print(f"wrote {name} ({size}x{size})")


if __name__ == "__main__":
    main()

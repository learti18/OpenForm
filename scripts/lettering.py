"""Rebuild the optional Latin outlines from the locked Inter dependency.
Run from the repository root with Python, fonttools and brotli installed.
The derived outline data retains the source font's SIL OFL 1.1 license.
"""
import json
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont


class Outline(BasePen):
    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.commands = []

    def _moveTo(self, p):
        self.commands.append([0, *p])

    def _lineTo(self, p):
        self.commands.append([1, *p])

    def _qCurveToOne(self, control, p):
        self.commands.append([2, *control, *p])

    def _curveToOne(self, a, b, p):
        self.commands.append([3, *a, *b, *p])


glyphs = {}
for subset in ["latin", "latin-ext"]:
    path = f"node_modules/@fontsource-variable/inter/files/inter-{subset}-wght-normal.woff2"
    font = TTFont(path)
    shapes = font.getGlyphSet()
    for code, name in sorted(font.getBestCmap().items()):
        if code < 32 or code > 0x24F:
            continue
        pen = Outline(shapes)
        shapes[name].draw(pen)
        glyphs[chr(code)] = [shapes[name].width, pen.commands]

data = {
    "credit": "Copyright 2020 The Inter Project Authors. SIL OFL 1.1. See THIRD_PARTY_NOTICES.txt",
    "height": font["OS/2"].sCapHeight,
    "glyphs": glyphs,
}
target = Path("assets/lettering.json")
target.parent.mkdir(exist_ok=True)
target.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf8")

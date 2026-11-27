#!/usr/bin/env python3
"""Make a letter-spaced copy of a pixel font: Herdr's UI kit has no letter spacing.

    python3 space-font.py fonts/Galmuri11.ttf "Galmuri11 Spaced" 100

Adds the given units to every glyph's advance (Galmuri11: 1200 units per em,
100 units = one pixel at 12px) and renames the family, so the copy loads beside
the original. Writes <family without spaces>[-Style].ttf next to the input.
Needs fontTools (pip install fonttools).
"""
import os, sys
from fontTools.ttLib import TTFont

src, family, extra = sys.argv[1], sys.argv[2], int(sys.argv[3])
font = TTFont(src)
hmtx = font["hmtx"]
for glyph, (advance, lsb) in list(hmtx.metrics.items()):
    if advance > 0:
        hmtx.metrics[glyph] = (advance + extra, lsb)
font["hhea"].advanceWidthMax += extra

name = font["name"]
style = name.getDebugName(17) or name.getDebugName(2) or "Regular"
for rec in name.names:
    if rec.nameID in (1, 16):
        rec.string = family
    elif rec.nameID in (2, 17):
        rec.string = style
    elif rec.nameID in (4,):
        rec.string = f"{family} {style}".replace(" Regular", "")
    elif rec.nameID in (3, 6):
        rec.string = f"{family.replace(' ', '')}-{style.replace(' ', '')}"

out = os.path.join(os.path.dirname(src), f"{family.replace(' ', '')}{'' if style == 'Regular' else '-' + style}.ttf")
font.save(out)
print(out)

#!/usr/bin/env python3
"""Draw the small pixel icons for the status bar buttons and the machine rows.

Original 16x16 drawings in the v83 manner (black outline, flat fills, one highlight),
written as 64x64 PNGs (each pixel 4x4, no smoothing) next to this file.
Run: python build-icons.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image

PALETTE = {
    "k": "#1d1d22", "w": "#ffffff", "l": "#d8dde6", "g": "#9aa3ad", "d": "#5a6270",
    "b": "#4f9fe0", "B": "#1f5fae", "c": "#9fe3ff", "y": "#ffd84a", "Y": "#e0a000",
    "r": "#e8453c", "R": "#a31f1a", "p": "#fff6d8", "n": "#e8cfa0",
    "G": "#6cc04a", "H": "#3d8a2e",
}

ICONS = {
    # This computer: a laptop.
    "computer": """
................
..kkkkkkkkkkkk..
..kddddddddddk..
..kdccbbbbbbdk..
..kdcbbbbbbbdk..
..kdbbbbbbbbdk..
..kdbbbbbbbbdk..
..kdbbbbbbbBdk..
..kddddddddddk..
.kkkkkkkkkkkkkk.
kwllllllllllllgk
klgglgglgglgglgk
kllllllllllllldk
.kkkkkkkkkkkkkk.
................
................""",
    # Another machine: a flying saucer.
    "remote": """
................
................
......kkkk......
.....kyyywk.....
....kyyyyyyk....
....kYyyyyYk....
..kkkkkkkkkkkk..
.kwlllllllllllk.
kglrglrglrglrggk
.kddddddddddddk.
..kkkkkkkkkkkk..
...kyk....kyk...
...k.k....k.k...
................
................
................""",
    # CLIPS: a camera.
    "clips": """
................
................
...kkkk.........
.kkkddkkkkkkkkk.
.kllllllllllllk.
.klkkkkkkkklrrk.
.klkBccbbBklllk.
.klkBcbbbBklllk.
.klkBbbbbBklllk.
.klkBBBBBBklllk.
.klkkkkkkkklllk.
.kllllllllllllk.
.kddddddddddddk.
..kkkkkkkkkkkk..
................
................""",
    # REVIEW: a checklist, two items ticked.
    "review": """
................
...kkkkkkkkkk...
...kppppppppk...
...kGGpddddpk...
...kppppppppk...
...kGGpddddpk...
...kppppppppk...
...kggpddddpk...
...kppppppppk...
...kggpddddpk...
...kppppppppk...
...kkkkkkkkkk...
................
................
................
................""",
    # MR: a sealed envelope.
    "mr": """
................
................
.kkkkkkkkkkkkkk.
.kpkppppppppkpk.
.kppkppppppkppk.
.kpppkppppkpppk.
.kppppkrrkppppk.
.kpppprRRrppppk.
.kppppprrpppppk.
.kppppppppppppk.
.knnnnnnnnnnnnk.
.kkkkkkkkkkkkkk.
................
................
................
................""",
    # CI/CD: a cog.
    "cicd": """
................
......kkkk......
..kkk.kllk.kkk..
..kllkllllkllk..
..kllllllllllk..
...kllkkkkllk...
.kkkllkddkllkkk.
.kllllkddkllllk.
.kllllkddkllllk.
.kkkllkddkllkkk.
...kllkkkkllk...
..kllllllllllk..
..kllkllllkllk..
..kkk.kllk.kkk..
......kkkk......
................""",
    # BG: a framed landscape.
    "bg": """
................
.kkkkkkkkkkkkkk.
.kYYYYYYYYYYYYk.
.kYkkkkkkkkkkYk.
.kYkccccccwwkYk.
.kYkccyycccckYk.
.kYkcccccGGckYk.
.kYkGcccGGGGkYk.
.kYkGGGGGGHHkYk.
.kYkHHGGGHHHkYk.
.kYkkkkkkkkkkYk.
.kYYYYYYYYYYYYk.
.kkkkkkkkkkkkkk.
................
................
................""",
    # AWAKE: an alarm clock.
    "awake": """
................
..kk........kk..
.kyyk..kk..kyyk.
.kyykkkrrkkkyyk.
..kkrrrrrrrrkk..
...krwwwwwwrk...
..krwwwkwwwwrk..
..krwwwkwwwwrk..
..krwwwkkkwwrk..
..krwwwwwwwwrk..
...krwwwwwwrk...
....krrrrrrk....
...kk......kk...
................
................
................""",
}

SCALE = 4
here = Path(__file__).parent
for name, art in ICONS.items():
    rows = art.strip("\n").split("\n")
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), (name, [len(r) for r in rows])
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                im.putpixel((x, y), Image.new("RGB", (1, 1), PALETTE[ch]).getpixel((0, 0)) + (255,))
    im.resize((16 * SCALE, 16 * SCALE), Image.NEAREST).save(here / f"{name}.png")
    print(f"{name}.png")

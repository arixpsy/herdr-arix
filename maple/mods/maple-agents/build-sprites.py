#!/usr/bin/env python3
"""Turn a folder of MapleStory pet frames into the agent tile sprites.

    python3 build-sprites.py ~/Downloads/kino [name]

The folder holds frames named <animation>_<n>.png (stand0_0.png, move_3.png, ...).
This writes sprites/<name>/<status>.webp next to this script, one looping
animated WebP per agent status. Frames differ in size and carry no origin, so
each is placed on one shared canvas by its bottom edge (pets stand on the floor),
centred, or left-aligned where a speech bubble sits to the right.

Needs Pillow (pip install pillow).
"""
import glob, os, re, sys
from PIL import Image

# Agent status -> the pet animations to try, in order, and ms per frame.
STATUS = {
    "working": (["move", "stand1", "stand0"], 140),
    "blocked": (["what", "hungry", "chat"], 120),
    "done": (["love", "chat", "stand0"], 120),
    "idle": (["sleep", "sit", "stand0"], 200),
}
# Bubbles drawn to the right of the body: keep the body where it is.
LEFT = {"what"}


def frames(src, anim):
    files = glob.glob(os.path.join(src, f"{anim}_*.png"))
    files.sort(key=lambda f: int(re.search(r"_(\d+)\.png$", f).group(1)))
    return [Image.open(f).convert("RGBA") for f in files]


def main():
    src = os.path.expanduser(sys.argv[1])
    name = sys.argv[2] if len(sys.argv) > 2 else os.path.basename(os.path.normpath(src))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites", name)
    os.makedirs(out, exist_ok=True)

    picked = {}
    for status, (anims, ms) in STATUS.items():
        anim = next((a for a in anims if frames(src, a)), None)
        if not anim:
            sys.exit(f"{src}: no frames for {status} (tried {', '.join(anims)})")
        picked[status] = (anim, frames(src, anim), ms)

    # One canvas for every status, so the pet stays the same size between them.
    w = max(f.width for _, fs, _ in picked.values() for f in fs)
    h = max(f.height for _, fs, _ in picked.values() for f in fs)
    for status, (anim, fs, ms) in picked.items():
        placed = []
        for f in fs:
            c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            x = 0 if anim in LEFT else (w - f.width) // 2
            c.alpha_composite(f, (x, h - f.height))
            placed.append(c)
        path = os.path.join(out, f"{status}.webp")
        placed[0].save(path, save_all=True, append_images=placed[1:], duration=ms, loop=0,
                       lossless=True, disposal=2)
        print(f"{status:8} {anim:7} {len(fs):2} frames  {path}")
    print(f"canvas {w}x{h}")


if __name__ == "__main__":
    main()

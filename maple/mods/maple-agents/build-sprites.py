#!/usr/bin/env python3
"""Turn a folder of MapleStory pet frames into the agent tile sprites.

    python3 build-sprites.py ~/Downloads/kino [name]
    python3 build-sprites.py ~/Downloads/sprites/*/     (every pet folder at once)

The folder holds frames named <animation>_<n>.png (stand0_0.png, move_3.png, ...).
This writes sprites/<name>/<status>.webp next to this script, one looping
animated WebP per agent status. Frames differ in size and carry no origin, so
each is placed on one shared canvas by its bottom edge (pets stand on the floor),
centred, or left-aligned where a speech bubble sits to the right (LEFT).

Needs Pillow (pip install pillow).
"""
import glob, os, re, sys
from PIL import Image

# Agent status -> the pet animations to try, in order, and ms per frame. The first
# with at least MIN_FRAMES frames wins; failing that, the first that exists.
STATUS = {
    "working": (["move", "stand1", "stand0"], 140),
    "blocked": (["what", "hungry", "cry", "chat", "angry"], 120),
    "done": (["love", "charming", "chat", "stand0"], 120),
    "idle": (["sleep", "rest0", "sit", "stand0"], 200),
}
MIN_FRAMES = 3
# Pets whose bubble sits to the right of the body in these animations: left-align
# those frames so the body stays put (centred, the body would slide left).
LEFT = {"kino": {"what"}}


def frames(src, anim):
    files = glob.glob(os.path.join(src, f"{anim}_*.png"))
    files.sort(key=lambda f: int(re.search(r"_(\d+)\.png$", f).group(1)))
    return [Image.open(f).convert("RGBA") for f in files]


def main():
    if len(sys.argv) > 2 and all(os.path.isdir(os.path.expanduser(a)) for a in sys.argv[1:]):
        for a in sys.argv[1:]:
            build(os.path.expanduser(a), None)
        return
    build(os.path.expanduser(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else None)


def build(src, name):
    # "Baby Nero" -> "baby-nero"
    name = name or re.sub(r"[^a-z0-9]+", "-", os.path.basename(os.path.normpath(src)).lower()).strip("-")
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites", name)
    os.makedirs(out, exist_ok=True)

    picked = {}
    for status, (anims, ms) in STATUS.items():
        have = [a for a in anims if frames(src, a)]
        anim = next((a for a in have if len(frames(src, a)) >= MIN_FRAMES), have[0] if have else None)
        if not anim:
            print(f"skip {src}: no frames for {status} (tried {', '.join(anims)})")
            return
        picked[status] = (anim, frames(src, anim), ms)

    # One canvas for every status, so the pet stays the same size between them.
    w = max(f.width for _, fs, _ in picked.values() for f in fs)
    h = max(f.height for _, fs, _ in picked.values() for f in fs)
    # Pad to the tile's 10:9 slot (60x54) so the tile can scale it without squashing.
    if w * 9 < h * 10:
        w = -(-h * 10 // 9)
    else:
        h = -(-w * 9 // 10)
    for status, (anim, fs, ms) in picked.items():
        placed = []
        for f in fs:
            c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            x = 0 if anim in LEFT.get(name, ()) else (w - f.width) // 2
            c.alpha_composite(f, (x, h - f.height))
            placed.append(c)
        path = os.path.join(out, f"{status}.webp")
        placed[0].save(path, save_all=True, append_images=placed[1:], duration=ms, loop=0,
                       lossless=True, disposal=2)
        # The first frame alone, shown while the agents panel's pause button is on.
        placed[0].save(os.path.join(out, f"{status}-still.png"))
        print(f"{name:13} {status:8} {anim:8} {len(fs):2} frames")
    print(f"{name:13} canvas {w}x{h}")


if __name__ == "__main__":
    main()

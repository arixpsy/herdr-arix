#!/usr/bin/env python3
"""Start the YouTube player's mpv in the background and return at once.

  play.py <url> [sidebar|window|audio]

It stops any mpv already playing, then runs mpv in a detached copy of itself.
In sidebar mode it runs in a new hc terminal instead and prints that
terminal's address; maple-yt-search shows the terminal in the yt-video block.
If every stream fails, the last mpv errors go to ~/.cache/ytplayer/error.txt.
Run it with python -B: a __pycache__ folder written here would reload the mod.
"""
import base64, json, os, random, re, struct, subprocess, sys, tempfile, threading, time

try:  # Unix only; on Windows cell_aspect() falls back to 2
    import fcntl, termios
except ImportError:
    fcntl = termios = None

sys.dont_write_bytecode = True
from mpvctl import IPC, ask

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ytplayer")
ERROR = os.path.join(CACHE, "error.txt")
LOG = os.path.join(tempfile.gettempdir(), "ytplayer.log")
HEIGHT = {"sidebar": 720, "window": 1080, "audio": 360}
# Sidebar frames are 640x360 (mpv letterboxes other shapes) at up to 30 fps.
APC = re.compile(rb"\x1b_G([^;\x1b]*);?([^\x1b]*)\x1b\\")
# YouTube answers 403 on the direct streams of some videos and drops the HLS
# streams of others, so try direct first and fall back to HLS.
FORMATS = [
    "bv*[height<={h}]+ba/b",
    "bv*[height<={h}][protocol^=m3u8]+ba[protocol^=m3u8]/b[protocol^=m3u8]",
]

if sys.platform == "darwin":
    os.environ["PATH"] = "/opt/homebrew/bin" + os.pathsep + os.environ.get("PATH", "")


LOADER = os.path.join(HERE, "loader")
LOCK = threading.Lock()
FIRST_FRAME = threading.Event()
LOADER_GONE = threading.Event()


def cell_aspect():
    """A cell's height over its width, from the terminal's pixel size (2 if unknown)."""
    if fcntl is None:
        return 2
    try:
        rows, cols, xpx, ypx = struct.unpack("HHHH", fcntl.ioctl(1, termios.TIOCGWINSZ, b"\0" * 8))
        return (ypx / rows) / (xpx / cols) if xpx and ypx else 2
    except OSError:
        return 2


def loader():
    """Until mpv's first frame: a random pet running, centered, over an EXP-style bar.

    The pet's PNG frames (from maple-agents' working.webp) go to the terminal once as
    images 100+; each tick places the next and removes the last placement.
    """
    out = sys.stdout.buffer
    out.write(b"\x1b[?25l\x1b[2J")
    pets = sorted(os.listdir(LOADER)) if os.path.isdir(LOADER) else []
    frames = []
    if pets:
        d = os.path.join(LOADER, random.choice(pets))
        names = sorted(os.listdir(d), key=lambda n: int(n.split(".")[0]))
        for i, name in enumerate(names):
            data = base64.b64encode(open(os.path.join(d, name), "rb").read())
            chunks = [data[j:j + 4096] for j in range(0, len(data), 4096)]
            for j, c in enumerate(chunks):
                head = (b"a=t,f=100,i=%d,q=2," % (100 + i) if j == 0 else b"") + b"m=%d" % (j < len(chunks) - 1)
                out.write(b"\x1b_G" + head + b";" + c + b"\x1b\\")
        frames = list(range(100, 100 + len(names)))
    pet_rows, bar_w, tick, last, shown = 6, 22, 0, None, None
    while not FIRST_FRAME.is_set():
        cols, rows = os.get_terminal_size()
        pet_cols = round(pet_rows * cell_aspect() * 80 / 72)
        top = max(0, (rows - pet_rows - 3) // 2)
        dots = "." * (tick // 3 % 4)
        word = f"LOADING{dots:<3}"
        # A block of EXP light sweeping along a dark gauge, back and forth.
        span = bar_w - 6
        at = tick % (2 * span)
        at = at if at < span else 2 * span - at
        bar = "".join("\u2588" if at <= k < at + 6 else "\u2591" for k in range(bar_w))
        # A full clear (ED 2) deletes the pet's images too, so a resize erases line by
        # line and drops the old placement; otherwise just the two text rows are rewritten.
        size = (cols, rows)
        buf = "\x1b[?25l"
        if size != shown:
            buf += "".join(f"\x1b[{r + 1};1H\x1b[2K" for r in range(rows))
            if last is not None:
                buf += f"\x1b_Ga=d,d=i,i={last},p=1,q=2\x1b\\"
            last, shown = None, size
        buf += f"\x1b[{top + pet_rows + 2};1H\x1b[2K\x1b[{top + pet_rows + 3};1H\x1b[2K"
        buf += f"\x1b[{top + pet_rows + 2};{max(1, (cols - len(word)) // 2 + 1)}H\x1b[1;38;2;238;255;0m{word}\x1b[0m"
        buf += f"\x1b[{top + pet_rows + 3};{max(1, (cols - bar_w) // 2 + 1)}H\x1b[38;2;153;221;0;48;2;29;42;29m{bar}\x1b[0m"
        with LOCK:
            if FIRST_FRAME.is_set():
                break
            out.write(buf.encode())
            if frames:
                img = frames[tick % len(frames)]
                out.write(f"\x1b[{top + 1};{max(1, (cols - pet_cols) // 2 + 1)}H".encode())
                out.write(b"\x1b_Ga=p,i=%d,p=1,C=1,q=2,c=%d,r=%d\x1b\\" % (img, pet_cols, pet_rows))
                if last is not None and last != img:
                    out.write(b"\x1b_Ga=d,d=i,i=%d,p=1,q=2\x1b\\" % last)
                last = img
            out.flush()
        tick += 1
        time.sleep(0.14)
    with LOCK:
        for img in frames:
            out.write(b"\x1b_Ga=d,d=I,i=%d,q=2\x1b\\" % img)
        out.write(b"\x1b[2J\x1b[H")
        out.flush()
    LOADER_GONE.set()


def show_frames(proc):
    """Copy mpv's Kitty frames to this terminal, double-buffered.

    mpv sends every frame as a new image, and Herdr keeps every image it was
    sent, so memory grows by the frame. Here frames alternate between images
    1 and 2: each is sent without showing it, placed once complete, and then
    the other one is deleted and freed. Replacing a single image in place
    blanks it while the new data arrives, which flickers. c/r scale the
    picture to the terminal's current size.
    """
    out, buf, cur = sys.stdout.buffer, b"", 1
    while True:
        data = proc.stdout.read1(1 << 16)
        if not data:
            break
        buf += data
        parts, end = [], 0
        for m in APC.finditer(buf):
            end = m.end()
            keys = dict(kv.split(b"=", 1) for kv in m.group(1).split(b",") if b"=" in kv)
            more = keys.get(b"m", b"0")
            if keys.get(b"a") == b"T":
                cur = 3 - cur
                head = b"a=t,f=%s,s=%s,v=%s,i=%d,q=2,m=%s" % (keys[b"f"], keys[b"s"], keys[b"v"], cur, more)
            elif b"a" not in keys:  # a continuation chunk of the frame
                head = b"m=" + more
            else:
                continue
            parts.append(b"\x1b_G" + head + b";" + m.group(2) + b"\x1b\\")
            if more == b"0":
                cols, rows = os.get_terminal_size()
                parts.append(b"\x1b[H\x1b_Ga=p,i=%d,p=1,C=1,q=2,c=%d,r=%d\x1b\\" % (cur, cols, rows))
                parts.append(b"\x1b_Ga=d,d=I,i=%d,q=2\x1b\\" % (3 - cur))
        buf = buf[end:]
        if parts:
            # The first frame ends the loader; it clears its pet and words first.
            if not FIRST_FRAME.is_set():
                FIRST_FRAME.set()
                LOADER_GONE.wait(1)
            with LOCK:
                out.write(b"".join(parts))
                out.flush()


def mpv(mode, fmt, url):
    args = ["mpv", "--log-file=" + LOG, "--input-ipc-server=" + IPC,
            # mpv buffers up to 200 MB of each stream by default. 32 MB ahead is minutes of video.
            "--demuxer-max-bytes=32MiB", "--demuxer-max-back-bytes=8MiB",
            "--ytdl-format=" + fmt, "--really-quiet"]
    if mode == "sidebar":
        # mpv can't measure a pipe, so give it the frame size outright.
        args += ["--vo=kitty", "--vo-kitty-width=640", "--vo-kitty-height=360",
                 "--vo-kitty-cols=80", "--vo-kitty-rows=24", "--vf=fps=30"]
    elif mode == "window":
        args += ["--ontop", "--no-border", "--geometry=480x270-24-24", "--autofit=480x270",
                 "--force-window=immediate"]
    else:
        args += ["--no-video"]
    proc = subprocess.Popen(args + [url], stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            stdout=subprocess.PIPE if mode == "sidebar" else subprocess.DEVNULL)
    if mode == "sidebar":
        show_frames(proc)
    return proc.wait()


def run(url, mode):
    if mode == "sidebar":
        threading.Thread(target=loader, daemon=True).start()
    for fmt in FORMATS:
        # mpv exits 2 when the video failed to load.
        if mpv(mode, fmt.format(h=HEIGHT.get(mode, 480)), url) != 2:
            return
    with open(LOG, encoding="utf-8", errors="replace") as f:
        errors = [re.sub(r"^\[[^]]*\]\[.\]\[[^]]*\] ", "", l)[:200]
                  for l in f if re.search(r"\]\[(e|f)\]\[", l)]
    with open(ERROR, "w", encoding="utf-8") as f:
        f.write("".join(errors[-4:]).strip() or "Playback failed.")


def start(url, mode):
    os.makedirs(CACHE, exist_ok=True)
    try:
        ask(["quit"])
        time.sleep(0.3)
    except OSError:
        pass
    if os.path.exists(ERROR):
        os.unlink(ERROR)
    cmd = [sys.executable, "-B", os.path.abspath(__file__), "--run", url, mode]
    if mode == "sidebar":
        # The terminal ends with mpv, and Herdr then drops its block from the layout.
        r = subprocess.run(["hc", "run", "--json", "--bg", "--no-parent", "--no-notify",
                            "--outlive-parent", "--name", "yt-video", "--cwd", HERE, "--"] + cmd,
                           capture_output=True, text=True)
        return {"terminal": json.loads(r.stdout)["address"]}
    kw = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=HERE)
    if os.name == "nt":
        kw["creationflags"] = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        kw["start_new_session"] = True
    subprocess.Popen(cmd, **kw)
    return {}


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--run":
        run(sys.argv[2], sys.argv[3])
    elif len(sys.argv) > 1:
        print(json.dumps(start(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "sidebar")))
    else:
        print(__doc__)

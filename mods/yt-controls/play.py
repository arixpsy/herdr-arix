#!/usr/bin/env python3
"""Start the YouTube player's mpv in the background and return at once.

  play.py <url> [sidebar|window|audio]

It stops any mpv already playing, then runs mpv in a detached copy of itself.
In sidebar mode mpv writes JPEG frames that the yt-video mod shows. If every
stream fails, the last mpv errors go to ~/.cache/ytplayer/error.txt.
Run it with python -B: a __pycache__ folder written here would reload the mod.
"""
import os, re, subprocess, sys, tempfile, threading, time

sys.dont_write_bytecode = True
from mpvctl import IPC, ask

HERE = os.path.dirname(os.path.abspath(__file__))
FRAME = os.path.join(HERE, "..", "yt-video", "frame.jpg")
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ytplayer")
FRAMES = os.path.join(CACHE, "frames")
ERROR = os.path.join(CACHE, "error.txt")
LOG = os.path.join(tempfile.gettempdir(), "ytplayer.log")
HEIGHT = {"sidebar": 720, "window": 1080, "audio": 360}
# Sidebar frames are always 640x360: scaled to fit, then padded with black, so
# the 16:9 screen block never stretches a vertical or 4:3 video.
SIDEBAR_VF = ("lavfi=[fps=12,scale=640:360:force_original_aspect_ratio=decrease,"
              "pad=640:360:(ow-iw)/2:(oh-ih)/2:black]")
# YouTube answers 403 on the direct streams of some videos and drops the HLS
# streams of others, so try direct first and fall back to HLS.
FORMATS = [
    "bv*[height<={h}]+ba/b",
    "bv*[height<={h}][protocol^=m3u8]+ba[protocol^=m3u8]/b[protocol^=m3u8]",
]

if sys.platform == "darwin":
    os.environ["PATH"] = "/opt/homebrew/bin" + os.pathsep + os.environ.get("PATH", "")


def sync_frames(proc):
    """Keep the yt-video mod's frame.jpg on mpv's newest finished frame.

    One file name on purpose: Herdr keeps every image it has shown under a new
    name or new content forever (about 1.2 MB per frame), but replaces a
    rewritten file in place. The cost is Herdr's file watcher, about 8 fps.
    """
    while proc.poll() is None:
        names = sorted(n for n in os.listdir(FRAMES) if n.endswith(".jpg"))
        if len(names) > 1:
            # mpv may still be writing the newest file, so show the one before it.
            try:
                os.replace(os.path.join(FRAMES, names[-2]), FRAME)
            except PermissionError:
                pass  # Windows refuses while Herdr has frame.jpg open; the next pass catches up.
            for n in names[:-2]:
                try:
                    os.unlink(os.path.join(FRAMES, n))
                except OSError:
                    pass
        time.sleep(0.03)
    for n in os.listdir(FRAMES):
        os.unlink(os.path.join(FRAMES, n))
    if os.path.exists(FRAME):
        os.unlink(FRAME)


def mpv(mode, fmt, url):
    args = ["mpv", "--log-file=" + LOG, "--input-ipc-server=" + IPC,
            # mpv buffers up to 200 MB of each stream by default. 32 MB ahead is minutes of video.
            "--demuxer-max-bytes=32MiB", "--demuxer-max-back-bytes=8MiB",
            "--ytdl-format=" + fmt, "--really-quiet"]
    if mode == "sidebar":
        os.makedirs(FRAMES, exist_ok=True)
        for n in os.listdir(FRAMES):
            os.unlink(os.path.join(FRAMES, n))
        args += ["--vo=image", "--vo-image-format=jpg", "--vo-image-jpeg-quality=85",
                 "--vo-image-outdir=" + FRAMES, "--vf=" + SIDEBAR_VF]
    elif mode == "window":
        args += ["--ontop", "--no-border", "--geometry=480x270-24-24", "--autofit=480x270",
                 "--force-window=immediate"]
    else:
        args += ["--no-video"]
    proc = subprocess.Popen(args + [url], stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if mode == "sidebar":
        threading.Thread(target=sync_frames, args=(proc,), daemon=True).start()
    rc = proc.wait()
    time.sleep(0.1)  # let sync_frames clean up
    return rc


def run(url, mode):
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
    kw = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=HERE)
    if os.name == "nt":
        kw["creationflags"] = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        kw["start_new_session"] = True
    subprocess.Popen(cmd, **kw)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--run":
        run(sys.argv[2], sys.argv[3])
    elif len(sys.argv) > 1:
        start(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "sidebar")
        print("{}")
    else:
        print(__doc__)

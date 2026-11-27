#!/usr/bin/env python3
"""Search YouTube for the maple-yt-search mod and fetch the results' thumbnails.

  search.py <query>   print [{"id", "title", "duration", "channel", "thumb"}]

Thumbnails go to mods/maple-yt-search/.thumbs (a hidden folder, so writing there
doesn't reload the mod); "thumb" is the path from Herdr's home, or null.
Run it with python -B: a __pycache__ folder written here would reload the mod.
"""
import json, os, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
THUMBS = os.path.join(HERE, "..", "maple-yt-search", ".thumbs")
KEEP = 300

if sys.platform == "darwin":
    os.environ["PATH"] = "/opt/homebrew/bin" + os.pathsep + os.environ.get("PATH", "")


def thumb(vid):
    path = os.path.join(THUMBS, vid + ".jpg")
    if not os.path.exists(path):
        try:
            with urllib.request.urlopen(f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg", timeout=8) as r:
                data = r.read()
            with open(path + ".part", "wb") as f:
                f.write(data)
            os.replace(path + ".part", path)
        except OSError:
            return None
    return f"mods/maple-yt-search/.thumbs/{vid}.jpg"


def prune():
    files = sorted((os.path.join(THUMBS, n) for n in os.listdir(THUMBS)), key=os.path.getmtime)
    for p in files[:-KEEP]:
        try:
            os.unlink(p)
        except OSError:
            pass


def main():
    q = " ".join(sys.argv[1:]).strip()
    found = subprocess.run(
        # On Windows yt-dlp writes a pipe in the ANSI code page unless told otherwise.
        ["yt-dlp", "--encoding", "utf-8", "--flat-playlist", "--print",
         "%(id)s\t%(title)s\t%(duration_string)s\t%(channel)s", "ytsearch15:" + q],
        capture_output=True, text=True, encoding="utf-8", errors="replace")
    rows = []
    for line in (found.stdout or "").splitlines():
        parts = line.split("\t")
        if len(parts) == 4 and parts[0]:
            rows.append({"id": parts[0], "title": parts[1],
                         "duration": "" if parts[2] == "NA" else parts[2],
                         "channel": "" if parts[3] == "NA" else parts[3]})
    if not rows:
        err = (found.stderr or "").strip().splitlines()
        print(json.dumps({"error": err[-1][:200] if err else "No results"}))
        return
    os.makedirs(THUMBS, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        for row, path in zip(rows, pool.map(thumb, [r["id"] for r in rows])):
            row["thumb"] = path
    prune()
    print(json.dumps(rows))


if __name__ == "__main__":
    main()

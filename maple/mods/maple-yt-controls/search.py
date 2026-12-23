#!/usr/bin/env python3
"""Search YouTube for the maple-yt-search mod and fetch the results' thumbnails.

  search.py <query>                 print {"channels": [...], "videos": [...]}
  search.py --channel <url or id> [videos|streams]
                                    print {"channel": {...}, "videos": [...]}

A video is {"id", "title", "duration", "channel", "thumb"}; a channel is
{"id", "title", "handle", "subscribers", "thumb", "url"}. Errors print {"error"}.

Thumbnails go to mods/maple-yt-search/.thumbs (a hidden folder, so writing there
doesn't reload the mod); "thumb" is the path from Herdr's home, or null.
Run it with python -B: a __pycache__ folder written here would reload the mod.
"""
import json, os, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
THUMBS = os.path.join(HERE, "..", "maple-yt-search", ".thumbs")
KEEP = 300
VIDEOS = 15
CHANNELS = 3
CHANNEL_VIDEOS = 30
# YouTube's own search filter for "Type: Channel".
CHANNEL_FILTER = "EgIQAg%3D%3D"

if sys.platform == "darwin":
    os.environ["PATH"] = "/opt/homebrew/bin" + os.pathsep + os.environ.get("PATH", "")


def ytdlp(*args):
    # On Windows yt-dlp writes a pipe in the ANSI code page unless told otherwise.
    return subprocess.run(["yt-dlp", "--encoding", "utf-8", "--flat-playlist", *args],
                          capture_output=True, text=True, encoding="utf-8", errors="replace")


def last_error(found, fallback):
    err = (found.stderr or "").strip().splitlines()
    return err[-1][:200] if err else fallback


def fetch(name, url):
    path = os.path.join(THUMBS, name + ".jpg")
    if not os.path.exists(path):
        try:
            with urllib.request.urlopen(url, timeout=8) as r:
                data = r.read()
            with open(path + ".part", "wb") as f:
                f.write(data)
            os.replace(path + ".part", path)
        except (OSError, ValueError):
            return None
    return f"mods/maple-yt-search/.thumbs/{name}.jpg"


def add_thumbs(rows, job):
    os.makedirs(THUMBS, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        for row, path in zip(rows, pool.map(job, rows)):
            row["thumb"] = path


def prune():
    files = sorted((os.path.join(THUMBS, n) for n in os.listdir(THUMBS)), key=os.path.getmtime)
    for p in files[:-KEEP]:
        try:
            os.unlink(p)
        except OSError:
            pass


def video_rows(found, channel=""):
    rows = []
    for line in (found.stdout or "").splitlines():
        parts = line.split("\t")
        # ytsearch can return a channel (a 24-char UC... id); videos have 11-char ids.
        if len(parts) == 4 and len(parts[0]) == 11:
            rows.append({"id": parts[0], "title": parts[1],
                         "duration": "" if parts[2] == "NA" else parts[2],
                         "channel": channel if parts[3] == "NA" else parts[3]})
    return rows


VIDEO_FORMAT = "%(id)s\t%(title)s\t%(duration_string)s\t%(channel)s"


def search_videos(q):
    return ytdlp("--print", VIDEO_FORMAT, f"ytsearch{VIDEOS}:" + q)


def search_channels(q):
    url = ("https://www.youtube.com/results?search_query=" + urllib.parse.quote_plus(q)
           + "&sp=" + CHANNEL_FILTER)
    return ytdlp("--playlist-end", str(CHANNELS), "-J", url)


def channel_row(e):
    thumbs = sorted(e.get("thumbnails") or [], key=lambda t: t.get("width") or 0)
    thumb = thumbs[-1]["url"] if thumbs else None
    if thumb and thumb.startswith("//"):
        thumb = "https:" + thumb
    return {"id": e.get("channel_id") or e.get("id"), "title": e.get("title") or e.get("channel") or "",
            "handle": e.get("uploader_id") or "", "subscribers": e.get("channel_follower_count"),
            "url": e.get("url") or e.get("channel_url"), "avatar": thumb}


def channel_thumb(c):
    return fetch("ch-" + c["id"], c["avatar"]) if c.get("avatar") and c.get("id") else None


def video_thumb(v):
    return fetch(v["id"], f"https://i.ytimg.com/vi/{v['id']}/mqdefault.jpg")


def search(q):
    with ThreadPoolExecutor(2) as pool:
        vids, chans = pool.submit(search_videos, q), pool.submit(search_channels, q)
        vids, chans = vids.result(), chans.result()
    videos = video_rows(vids)
    channels = []
    try:
        entries = json.loads(chans.stdout or "{}").get("entries") or []
        channels = [channel_row(e) for e in entries if e.get("ie_key") == "YoutubeTab"]
    except json.JSONDecodeError:
        pass
    if not videos and not channels:
        return {"error": last_error(vids, "No results")}
    add_thumbs(videos, video_thumb)
    add_thumbs(channels, channel_thumb)
    for c in channels:
        c.pop("avatar", None)
    return {"channels": channels, "videos": videos}


def clock(seconds):
    """Seconds as 1:05:48 or 14:34, "" when unknown (live)."""
    if not seconds:
        return ""
    s = int(seconds)
    h, m, s = s // 3600, s // 60 % 60, s % 60
    return f"{h}:{m:02}:{s:02}" if h else f"{m}:{s:02}"


def channel_base(ref):
    """A channel id, @handle or URL as the channel's base URL (no tab)."""
    if ref.startswith("UC") and "/" not in ref:
        return "https://www.youtube.com/channel/" + ref
    if ref.startswith("@"):
        return "https://www.youtube.com/" + ref
    base = ref.split("?")[0].rstrip("/")
    last = base.rsplit("/", 1)[-1]
    if last in ("videos", "streams", "shorts", "featured", "playlists", "community", "live"):
        base = base.rsplit("/", 1)[0]
    return base


def channel(ref, tab):
    found = ytdlp("--playlist-end", str(CHANNEL_VIDEOS), "-J", channel_base(ref) + "/" + tab)
    try:
        data = json.loads(found.stdout or "{}")
    except json.JSONDecodeError:
        data = {}
    if not data:
        return {"error": last_error(found, "Channel not found")}
    name = data.get("channel") or data.get("uploader") or ""
    # The tab's title is "<name> - Videos"; the channel name is what's wanted.
    info = {"id": data.get("channel_id") or "", "title": name,
            "handle": data.get("uploader_id") or "", "subscribers": data.get("channel_follower_count"),
            "url": data.get("channel_url") or channel_base(ref)}
    videos = []
    for e in data.get("entries") or []:
        if e.get("id") and e.get("ie_key") in (None, "Youtube"):
            videos.append({"id": e["id"], "title": e.get("title") or "",
                           "duration": clock(e.get("duration")), "channel": name})
    add_thumbs(videos, video_thumb)
    avatars = [t for t in data.get("thumbnails") or [] if t.get("id", "").startswith("avatar")]
    info["thumb"] = None
    if info["id"]:
        cached = os.path.join(THUMBS, "ch-" + info["id"] + ".jpg")
        if os.path.exists(cached):
            info["thumb"] = f"mods/maple-yt-search/.thumbs/ch-{info['id']}.jpg"
        elif avatars:
            info["thumb"] = fetch("ch-" + info["id"], avatars[-1]["url"])
    return {"channel": info, "videos": videos}


def main():
    if sys.argv[1:2] == ["--channel"]:
        ref = sys.argv[2] if len(sys.argv) > 2 else ""
        tab = sys.argv[3] if len(sys.argv) > 3 else "videos"
        out = channel(ref, tab if tab in ("videos", "streams") else "videos")
    else:
        q = " ".join(sys.argv[1:]).strip()
        out = search(q) if q else {"error": "No query"}
    if "error" not in out:
        prune()
    print(json.dumps(out))


if __name__ == "__main__":
    main()

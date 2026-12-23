# Arix

Herdr's main layout with square corners, wide caps section labels and a YouTube player in the left sidebar. The player stays on screen in every space and tab. You type a search into a native search box, click a result with a thumbnail, and the video replaces the results in the same 16:9 box at up to 30 fps. Play/pause, stop, a seek bar and a volume bar sit below it.

![Arix](preview.png)

## What you see

The window follows Herdr's `main` layout. It sets `paper` in light mode and `atom-one-dark` in dark mode. The terminals have 14px by 12px padding and fill the full width: the right-hand files and changes panel is removed.

The left sidebar, top to bottom:

1. **Brand bar**, 46px, with a bottom border: Herdr's 20px logo (`frame/welcome/herdr.png`), "HERDR" in Michroma 14px, then a search button that opens the picker and the sidebar toggle. On macOS it leaves 76px on the left for the window buttons.
2. **Spaces**: a "SPACES" header in Michroma 9.5px over a 1px rule. Rows are square. The selected row is `selected` with a 2px `accent` bar on its left edge, inset 5px top and bottom. Space badges have 1px corners.
3. **Agents**: an "AGENTS" header in Michroma 9.5px. Group labels (NEEDS YOU, DONE, WORKING, IDLE) are uppercase Michroma, each with its count in a small `input`-bordered box in JetBrains Mono 10px. The focused agent's row gets the same accent bar. Times are JetBrains Mono 10.5px.
4. **Screen** (`yt-screen`), always 16:9 of the sidebar's width (190px tall in a 338px sidebar). It shows one of two things:
   - **Search** (`yt-search`) while no video plays in the sidebar. A 34px top bar holds a `⌕` icon, an input with the placeholder "Search YouTube or paste a URL" (the icon turns `accent` while focused), and a mode chip in Michroma 8px that reads SIDEBAR, WINDOW or AUDIO. Below it are 46px result rows: a 60x34 thumbnail, the title at 12px, and "channel · duration" (or LIVE) in JetBrains Mono 10px `dim`. When empty it shows "Type a search and press Enter". While searching it shows a spinner and "SEARCHING".
   - **Video** (`yt-video`) while a video plays in sidebar mode: a terminal showing mpv's picture, inset by the layout's 14 by 12px terminal padding. Frames are 640x360, so mpv letterboxes a vertical or 4:3 video. Until the first frame arrives it shows "Loading video…" in the terminal font.
5. **Controls**, 82px (`yt-controls`), transparent with a top border, padded 12px by 6px:
   - The title at 11.5px, truncated, or "NOTHING PLAYING" in Michroma 9.5px.
   - Play/pause and stop buttons, a seek bar and `m:ss / m:ss` in JetBrains Mono 10px.
   - A mute button, a volume bar and the volume percent.
   - Buttons are 28x22px outlines in `input`. Bars are a 2px `border` track with an `accent` fill and a 2x10px marker.
6. **Footer**, 69px: the shipped Settings and Add machine links.

## How it behaves

- Type a search and press Enter. `yt-search` lists 15 results with thumbnails. Text that starts with `http` plays that URL directly.
- Click a result to play it. The row turns `selected`, gets the accent bar and shows a spinner with LOADING until mpv starts.
- Click the mode chip to cycle SIDEBAR, WINDOW (a floating mpv window) and AUDIO. Only SIDEBAR swaps the screen to the video.
- Stop, or the video ending, swaps the screen back to the search results.
- If a video fails, the player tries YouTube's HLS streams. If those fail too, the search box shows mpv's last error lines in `blocked`.
- Resizing the sidebar resizes the screen to stay 16:9. Dragging the screen's own border snaps back within 500ms.
- Press on a bar, drag, and release to seek or set the volume. Nothing changes until you release.
- The controls ask mpv for its state every 500ms.
- Agent statuses use the theme's `working`, `blocked`, `done` and `idle` colors, as in Herdr's `agents` mod.

## Built from

- **Layout.** `layouts/arix.json` is a clone of `main` 0.1.12 with `"titlebar": "none"`. The `sidebar` column (318px, min 44, max 480, not resizable) holds `brand` (`ayre-workspace-chrome`), `sidebar-lists` and `sidebar-footer` (`ayre-workspace-chrome`, 69px). `sidebar-lists` holds `spaces` (`ayre-spaces`) and `agents` (`ayre-agents`), weight 1 each and min 90, then the `yt-screen` stack (`{"px":151}`, resized at run time, no header) with the child `yt-search`, then `yt-controls` (`{"px":82}`). The `work` column holds the shipped `tabs` (42px), a `work-body` row (padding 8, gap 8) with the tab block `main` (pane frames with radius 0, the shipped `pane` header at 30px, border `border`, focus `accent`), and `workspace-status` (28px).
- **`ayre-spaces`, `ayre-agents`, `ayre-workspace-chrome`** are `mod.clone`s of Herdr's `spaces`, `agents` and `workspace-chrome` 0.1.17, restyled as described above. Their own backgrounds are removed so the layout's shows through.
- **`fonts/Michroma-Regular.ttf`** is Michroma from Google Fonts (OFL), for the wide caps labels.
- **`yt-search`** (`"place": "none"`) runs `python3 -B mods/yt-controls/search.py <query>` and `play.py <url> <mode>` through `exec` (`python` on Windows, chosen with `window().platform`). A 1s timer watches `shared("yt.playing")` and `~/.cache/ytplayer/error.txt`.
- **`search.py`** runs `yt-dlp --flat-playlist ytsearch15:<query>`, downloads each `mqdefault` thumbnail into `mods/yt-search/.thumbs` with 8 threads (keeping the newest 300), and prints the results as JSON.
- **`play.py`** quits any running mpv. In window and audio mode it starts a detached copy of itself that runs mpv and prints `{}`. In sidebar mode it starts that copy in a new terminal (`hc run --json --bg --no-parent --no-notify --outlive-parent --name yt-video`) and prints `{"terminal": "<address>"}`. There mpv runs with `--vo=kitty --vo-kitty-width=640 --vo-kitty-height=360 --vf=fps=30`, its stdout piped back to `play.py`, which resends each frame to the terminal: sent as image 1 or 2 in turn without showing it (`a=t`), then placed once complete (`a=p`, `c`/`r` set to the terminal's current columns and rows), then the other image deleted (`a=d,d=I`). On failure it writes mpv's last errors to `error.txt`.
- **`yt-search`** puts the returned address into the layout: it copies `layout()`, sets the `yt-screen` stack's `yt-video` child to `{"terminal": "<address>"}`, and calls `layout.set`. When mpv stops, the terminal ends and Herdr drops the block by itself.
- **`yt-controls`** (`"place": "none"`) runs `mpvctl.py` for state and commands and sets `setShared("yt.playing", ...)`. It runs the screen too: `layout.select {stack: "yt-screen", child}` picks `yt-video` when mpv reports `vo` `kitty` and that block exists, and `yt-search` otherwise, and `layout.resize {id: "yt-screen", px}` keeps the stack at `width / zoom * 9 / 16`.
- **`mpvctl.py`** talks to mpv's IPC server at `~/.cache/ytplayer/mpv.sock` (the named pipe `\\.\pipe\ytplayer-mpv` on Windows): `state`, `toggle`, `seek <sec>`, `volume <0-100>`, `mute`, `stop`.
- **Programs it runs:** `python3`, `mpv` and `yt-dlp`. **It reaches the network:** YouTube, through yt-dlp and mpv. **It writes outside its folder:** `~/.cache/ytplayer/`.

## Watch out

- **Use `props()` from `herdr`, not the props argument of `init`.** The argument is empty in this version.
- **Don't pass mpv's Kitty output straight to the terminal.** mpv sends every frame as a new image with no id, and Herdr keeps them all: about 45 MB a second. Herdr also draws nothing from mpv's raw output. Resending the image data under fixed ids keeps memory flat (20 minutes of playback grew Herdr by 23 MB).
- **Double-buffer the frames.** Replacing one image in place blanks it while the new frame arrives, which flickers (13 of 30 screenshots were blank). Two ids, placed only once complete, give none.
- **Don't use `image()` in a mod for video.** Herdr caches every image file it has shown, and its file watcher shows rewrites of one file at only about 8 fps.
- **Terminal padding is layout-wide.** A block's own `terminal_padding` does nothing yet, and Kitty images scale to whole cells, so the video can't reach the box's edges.
- **Run Python with `-B`.** Every file change under a mod's folder reloads that mod, including a new `__pycache__` folder. Thumbnails live in a hidden folder (`.thumbs`) for the same reason.
- **Start mpv detached.** `exec` waits for its program, so `play.py` returns at once and leaves mpv to a copy started in a new session (`DETACHED_PROCESS` on Windows).
- **Size and switch the screen from `yt-controls`.** It keeps its state and already polls mpv.
- **The clone mods need Michroma.** Without the font file, labels fall back to the UI font.
- **On Windows, `python3` opens the Microsoft Store.** Use `python`.
- **YouTube answers 403 on the direct streams of some videos** and drops the HLS streams of others, which is why the player tries both. Keep yt-dlp updated.

## Done when

- `herdr-app check` passes for all five mods.
- `layout.switch {"name":"arix"}` shows the screen and controls under the agents list, and `herdr-app status` lists no errors.
- With the sidebar at 338px, the screen is 190px tall. Resizing the sidebar changes it to match.
- Searching "lofi" lists 15 results with thumbnails within a few seconds.
- Clicking a result swaps the screen to the video within about 15 seconds, and the controls show its title and duration. Screenshots 40ms apart each show a new frame, and none is blank.
- Herdr's memory stays within a few tens of MB over 20 minutes of playback.
- Pause, a seek to 0:30 and volume 40 each show up in `python3 -B mods/yt-controls/mpvctl.py state`.
- Stop swaps the screen back to the results.
- No `__pycache__` folder appears under `mods/yt-controls`.

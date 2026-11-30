# Maple

A skin of the Arix layout in the style of MapleStory before the Big Bang update (game version 83, 2009). The sidebar's panels are drawn like the game's Character Stat and Item Inventory windows: a periwinkle frame, a white title box with pixel capitals and a cream body. Each agent is a tile with one of 12 animated MapleStory pets whose animation shows the agent's status. The YouTube player's controls look like the game's status bar, with an EXP gauge for seeking and an MP gauge for volume.

## What you see

Left to right: a 380px sidebar, then the work area.

**Sidebar**, a vertical gradient from `#a9bbd9` to `#8ea2c6`. Top to bottom:

1. **Header**, 46px. A blue band (`#9fb2d2` to `#7f93b8`) with a white 1px line on top and a `#557799` line at the bottom. It holds a 22px white tile with the red maple leaf from the game's login logo, "HERDR" in Silkscreen Bold 15px white, and a yellow badge (`#ffcc00`, text `#553300`) showing Herdr's running version, such as "V.0.1.18". On the right are a search button (opens the picker) and a sidebar toggle, both 22px translucent white squares. On macOS the header leaves 80px for the window buttons.
2. **Panels.** Spaces, Agents and YouTube are stacked with 6px padding and 6px gaps. Each panel is a `#aabbd8` box with a 1px white border and 6px corners. Inside each one is a 24px white title box (border `#8899bb`, 4px corners) with the panel name in Silkscreen 12px, then a cream body (`#efede2`) with a 1px white border.
   - **Spaces.** The panel sizes itself to its rows (47px plus 30px a row, 90 to 420px). Each row has an 18px colored letter tag (2px corners, white text), the space name in Galmuri11 Spaced 13px, and the repo and branch on the right in 12px `#8a8676`. The tag colors are `#3d9bb0`, `#e08a2e`, `#4a7fd6`, `#cc5588`, `#99aa33` and `#c84444`. A blue "+" button in the title box makes a new space.
   - **Agents.** Each agent is a 68px tile (`#f8f6ec`, 1px `#ccccbb` border, 3px corners). A 66 by 58px slot on the left holds the pet at 60 by 54px. To its right are the space name in Galmuri11 Spaced Bold 13px, the active tab's title in 11px `#8a8676` (sorted by space, where the group header already names the space, these are the tab title and the program name instead), and a status word in Silkscreen 9px: RUNNING `#5c8a00`, NEEDS YOU `#dd1111`, DONE `#0b78e3`, IDLE `#8a8676`. Sub-agents hang under their parent by a tree line as 48px tiles with a 40 by 36px pet. The default sort groups tiles under WORKING and IDLE headers in Silkscreen 10.5px; sorted by space, the headers are space names in Galmuri11 Spaced 12px. The count sits in a 15px periwinkle square tag (`#7f93b8`, a soft white edge, white Silkscreen 8px digits), like the spaces list's letter tags.
   - **YouTube.** A white search field (1px `#8899bb` border, `#002255` while focused) with the game's orange SEARCH button sprite (38 by 17px) at its right end. Results are 48px rows: a 62 by 38px thumbnail in a slot, the title in 12px and the channel and length in 12px `#7d7a6c`. While there are no results and nothing plays, the panel folds to 80px: the title box and the search field. Searching opens it to 16:9 of the sidebar's width, and while a video plays in the sidebar, the video fills it.
3. **Player controls**, 92px. A glossy silver gradient (`#f4f7f7` to `#9fb7b7`) with a white line across the middle. A dark green box (`#33402f` to `#1d2a1d`, black border) holds a black "LV." plate with the play time in gold Silkscreen Bold, then the title in white. Below it are two rows. The first has play/pause and stop as 26 by 18px glossy blue buttons, then "EXP" and the seek gauge, labelled like `[42.10%]`. The second has mute, then "MP" and the volume gauge, labelled like `70 / 100`. The gauges are black-edged and 14px tall with faint ticks every 10%: EXP fills `#eeff00` to `#99dd00`, MP fills `#33ccff` to `#0066ee`.
4. **Footer**, 48px, the same silver gradient. It has two glossy blue buttons, SETTINGS and + MACHINE. (The header's search button and the status bar's hint open the command palette.) SETTINGS shows "SETTINGS ●" while an update is waiting.

**Work area.** A 42px tab bar and a 28px status bar, both in Galmuri11 Spaced, with the tab text at 12px and the status text at 11px. The tab bar is the sidebar header's periwinkle band (`#9fb2d2` to `#7f93b8`) with a `#557799` bottom line. Its tabs are inventory-style tabs with 4px top corners: inactive ones 27px, `#d6dbe6` with a `#8899bb` border and `#4a5878` text; the active one 31px, white with a `#557799` border and no bottom edge, so it stands on the line. The bar has no Files or Changes buttons. The status bar's right end has 18px glossy blue buttons before the commands hint: CI/CD ON (CI/CD OFF while off, faded), a thin `#7f93b8` divider, then BG ON (BG OFF while off, faded) and SHUFFLE. Between them, panes sit on the periwinkle canvas (`#9fb2d2`) with 8px padding and gaps, a 1px `#557799` border and 6px corners, and a 30px `maple-pane` header: the same periwinkle band holding a white 21px title box (1px `#8899bb`) with the program icon, the name in Galmuri11 Spaced Bold 12px and the folder in 11px `#7d7a6c`. On the right of the box: a filling EXP gauge while working, a red NEEDS YOU badge while blocked, a blue gem when done. Split, zoom and close appear in white on hover. The focused pane's header band is the selection blue (`#4f8fe0` to `#2a62c9`) and its title box gets a `#1d4f9c` border and a 3px pink (`#cc5588`) left edge; the others keep the periwinkle. Terminals are dark: the `maple` theme has background `#2b2d33`, text `#ecebe4`, cursor `#ff7aa8` and a bright ANSI palette, and Herdr's own popups use matching grays (`#31343b`). They are 70% opaque (`terminal_opacity: 0.7`), so a MapleStory-style background picture shows through each pane, faded. The picture is one of seven in `maple-chrome/backgrounds/`: park, outdoor garden, school backyard, street, indoor garden, mystic forest and inside subway.

**Pipelines strip**, 30px, between the panes and the status bar while CI/CD is ON. It is the status bar's dark green gauge box with a black `CI/CD` plate in gold, then one segment per GitLab pipeline the focused Claude session tracks: the repo name in Silkscreen, and a 14px EXP-style gauge that fills with finished jobs over all jobs. The gauge is yellow-green and pulsing while running, MP blue when passed, HP red when failed, orange for manual, gray for canceled or skipped, with a label like `RUN MAIN 69/168` or `PASS !188 5H`. With nothing tracked it shows a hint to run `herdr-track`. Clicking a segment expands the strip to 230px: a header line with the repo, pipeline number and branch and an OPEN IN GITLAB button, then one 220px periwinkle panel per stage (white title box, scrolling sideways) holding 22px white job tiles with a round status mark, the job name and a count badge for matrix jobs. Manual jobs carry an orange PLAY button and failed ones a blue RETRY.

Scrollbars are Herdr's own gray bar. A list leaves 16px for it only while it has something to scroll.

**Notifications** look like the game's NPC chat window: a `#e4e4e0` frame with a 1px white edge. On the left is a 62px column with a `#d6d6d0` portrait slot (1px `#555555` border) holding the agent's pet, and a 13px navy bar (`#113355`) under it with the pet's name in Silkscreen 7px, such as "MICROSLIME". General messages show the maple leaf and "HERDR". On the right is a white text box (1px `#9a9a94`) with the title in bold `#113355` and the message on the next line, both Galmuri11 Spaced 11.5px and cut to one line each. Under the box sit the game's orange OK (46 by 18px) and green END CHAT (85 by 18px) buttons, right-aligned.

**Right-click menus** for terminals, tabs and spaces look like the game's player menu: a `#111111` panel with a 1px white edge, an 18px blue title bar (`#3366aa`, 1px `#99bbee`) reading TERMINAL, TAB or SPACE, and 20px light-blue pill items (`#33aadd`, `#55ccff` when hovered or selected) with a white dot, the label in Silkscreen 9px capitals and the key on the right in `#d8f2ff`.

## How it behaves

- **Agent status** is the pet's animation:
  - working: the pet walks
  - blocked: Kino and Microyeti show a "?" bubble. Baby Nero, Pink Bean, Samoyed and the three spirits look hungry. Jr. Balrog, Microslime and Mini Yeti cry. Penguin chats.
  - done: hearts
  - idle: the pet sleeps
- **Pets.** Baby Nero, Jr. Balrog, Kino, Microslime, Microyeti, Mini Yeti, Penguin, Pink Bean, Rock Spirit, Samoyed, Small Spirit and Tree Spirit. A sub-agent shows its top-level parent's pet.
- **Selection.** The selected space and the focused agent tile are white with a 2px `#2a62c9` outline. Other tiles get a `#8899bb` border on hover.
- **Agent tiles.** Clicking a tile focuses its pane. A pinned tile always shows the game's "Maple Flag" item icon; clicking it unpins. Hovering an unpinned tile shows the flag faded; clicking it pins. A parent with sub-agents shows a fold button, the game's blue − (open) or + (folded). Clicking a sub-agent tile focuses it, or peeks at it if it has no pane.
- **Spaces.** Clicking a row switches to that space, right-clicking opens its menu, and dragging reorders. In a long row the repo and branch shrink and disappear before the name is shortened.
- **Narrow sidebar** (under 160px):
  - Spaces become full-width 34px colored letter blocks. A small dot sits on the corner when an agent in that space is blocked or done.
  - Agents become 52 by 48px pet slots with the space's letter tag in the top-left corner. Hovering shows space, tab and status. Under them, a 48 by 20px glossy blue "»" button, like the footer's, expands the sidebar again.
  - The YouTube panel hides, and the controls shrink to play/pause, stop and the two gauges. The panel comes back when the sidebar widens again, within about half a second.
- **Background.** Each tab keeps its own picture from `maple-chrome/backgrounds/`, saved in shared `maple.tabBackgrounds` (tab id to image path) so it survives restarts. A tab seen for the first time gets a random one, other than the picture showing. Switching tabs or spaces makes `maple-status` swap the pane frame's `background` with `layout.set`. SHUFFLE picks a new picture for the current tab. BG OFF removes the picture and sets `terminal_opacity` back to 1; BG ON brings back each tab's picture at 0.7. The on/off choice is kept in shared `maple.background`. Closed tabs are dropped from the map. Any `.jpg` or `.png` added to the folder joins the pool.
- **YouTube.**
  - Enter or the SEARCH button searches YouTube; a URL plays at once. While a video starts, its row shows a filling EXP gauge and "LOADING". Until mpv's first frame, the video screen shows a random pet running, centered over "LOADING" in `#eeff00` and a dark green gauge with a sweeping `#99dd00` block.
  - The seek and volume gauges drag. Videos always play in the sidebar.
  - The controls poll mpv twice a second.
- **Pipelines.** A Claude session tracks a pipeline by labelling its own Herdr terminal `maple.pipelines` with `herdr-track` (`herdr-track`, `herdr-track <project> [<pipeline-id>|@<ref>]`, `herdr-track <pipeline URL>`, `--remove`, `--clear`, `--list`). The strip shows the focused terminal's entries and follows focus. It polls `glab api` every 20s, then 10s, 5s and 3s as the furthest running pipeline passes 50%, 80% and 95% of its jobs; 15s while pending with no jobs counted; 60s when nothing runs; not while the window is hidden. Tracking changes, expanding and actions fetch at once. PLAY and RETRY need two clicks: the first turns the button red with SURE? for 3s. On a grouped tile they act on every job in the group. CI/CD OFF hides the strip and keeps what sessions track.
- **Notifications.** The pet in the portrait acts out the notification's level: hearts for success (an agent finished), its blocked animation for warning or error, sleeping for info. OK, or a click anywhere on it, runs the notification's action, such as `agent.focus`; END CHAT only dismisses it. A notification with no action has no OK.
- **Sounds.** An agent finishing plays the game's quest-clear jingle (`maple-chrome/sounds/quest-clear.mp3`, 2.4s); an agent needing you plays the party-invite ping (`party-invite.mp3`, 1s). These come from `settings.json` (see Watch out).
- **Right-click menus.** The same items and keys as Herdr's own menu: ↑ and ↓ move, Enter runs, Esc closes.

## Built from

**Layout** (`layouts/maple.json`): a root row with `sidebar` (column, 380px, not resizable) and `work` (column).
- `sidebar` holds `brand` (block, `maple-chrome`, `window_drag`), `sidebar-lists` (column) and `sidebar-footer` (block, `maple-chrome` with props `{footer: true}`).
- `sidebar-lists` holds `spaces` (`maple-spaces`), `agents` (`maple-agents`), `yt-screen` (a stack whose child `yt-search` is `maple-yt-search`) and `yt-controls` (`maple-yt-controls`).
- `work` holds `tabs` (`maple-tabs`), `work-body` (row with the `main` block, `{tab: "active"}`, whose pane frame header is `maple-pane`), `pipelines` (`maple-pipelines`, 30px) and `status` (`maple-status`).
- The root sets `theme: "maple"`, `ui_font: "Arial"`, `titlebar: "none"`, `toast: "maple-toast"` and `terminal_menu: "maple-menu"`.
- `maple-yt-search` adds a `yt-video` block, holding the mpv terminal, to `yt-screen` with `layout.set`.

**Theme** (`themes/maple.json`): terminal colors plus panel colors such as `canvas`, `chrome` and `selected`, and the status colors used for working, blocked, done and idle.

**Mods:**
- `maple-chrome`: the header and footer, plus the shared kit `maple.js` (palette `M`, `panelTheme`, `titleBar`, `button`, `tag`, `gauge`, `gradient`, `scrollArea`). Mods can't import across folders, so `maple-spaces`, `maple-agents`, `maple-yt-search`, `maple-yt-controls`, `maple-status`, `maple-toast`, `maple-menu`, `maple-tabs`, `maple-pane` and `maple-pipelines` each carry an identical copy of `maple.js`. The fonts load from `maple-chrome/fonts/`.
- `maple-spaces` and `maple-agents`: copies of Herdr's `spaces` and `agents` mods with the Maple look. Agents pick a pet folder from `sprites/` by a hash of their top-level parent's address (from `terminals()` parents), so each agent keeps the same pet and sub-agents share their parent's.
- `maple-yt-search` and `maple-yt-controls`: the YouTube player. `search.py` runs `yt-dlp` and saves thumbnails to `maple-yt-search/.thumbs`. `play.py` starts `mpv` in an `hc` terminal. `mpvctl.py` talks to mpv over its IPC socket at `~/.cache/ytplayer/mpv.sock`.
- `maple-tabs` and `maple-status`: copies of Herdr's `tabs` and `workspace-status` with the font changed. `maple-tabs` also has the inventory-style tabs and the Files and Changes buttons removed.
- `maple-pipelines`: the pipelines strip and its `track` helper (Python). It reads the focused terminal's `maple.pipelines` label from `terminals()` and calls `glab api` for `projects/<id>/pipelines`, `/pipelines/<id>/jobs` (paged 100 at a time) and `POST /jobs/<id>/play` or `/retry`.
- `maple-pane`: a copy of Herdr's `pane` header with the periwinkle band and white title box; the layout's tab frame uses it as `header`. `maple-status` also owns the background: the launch pick and the BG ON/OFF and SHUFFLE buttons.
- `maple-toast`: the notification mod (the layout's `toast`). It picks the portrait pet the same way as `maple-agents`, from `action.args.terminal`.
- `maple-menu`: a copy of Herdr's `menu` with the player-menu look. It is the layout's `terminal_menu`, and `maple-tabs` and `maple-spaces` open it for their right-click menus.

**Herdr calls:** `run` with `space.select`, `space.new`, `space.move`, `pane.focus`, `terminal.peek`, `terminal.pin`, `layout.select`, `layout.resize`, `layout.hide`, `layout.show`, `layout.set`, `app.settings`, `app.palette`, `mod.open`. Also `setAgentOrder`, `shared` / `setShared` (`space.colors`, `yt.playing`, `agents.sort`), `exec`, `updates()`.

**Programs:** `python3`, `yt-dlp`, `mpv`, `hc`, and `glab` logged in to your GitLab for the pipelines strip.

**Art:**
- From the version 83 game files (UI.wz and the item icons, read through maplestory.io): `maple-leaf.png` (the login logo's leaf), `maple-yt-search/search-*.png` (Item Search window), `maple-agents/icons/fold-open.png` and `fold-closed.png` (Basic.img BtMin and BtMax) and `maple-agents/icons/flag.png` (the "Maple Flag" item) and `maple-toast/ok*.png` and `end-chat*.png` (the NPC chat window, UtilDlgEx).
- From the game's Sound.wz: `maple-chrome/sounds/quest-clear.mp3` (Game.img/QuestClear) and `party-invite.mp3` (UI.img/Invite), MP3 data taken out of the WZ sound header.
- `maple-agents/sprites/<pet>/*.webp` are the 12 pets' frames, built into one looping animated WebP per status by `build-sprites.py`.
- The palette colors come from pixels in the Character Stat window, the Item Inventory window, the status bar and the OK button.

**Fonts** (SIL Open Font License, licenses next to them):
- Silkscreen Regular and Bold.
- Galmuri11 Spaced: Galmuri11 with one extra pixel (100 units) after every glyph, made by `space-font.py`, because Herdr's UI kit has no letter spacing.
- DotGothic16 Regular: the body font on Windows instead of Galmuri11 Spaced (see Watch out).

## Watch out

- **New fonts.** Herdr loads font files only at start and on a look change. After copying the fonts, run `herdr-app do app.theme --name maple`. A mod drawn before the fonts loaded keeps the fallback font until it re-renders; saving its `main.js` re-renders it.
- **Animated pets.** `.frames()` only cycles text, so the pets are animated WebP files. Herdr's `image()` plays them natively. Pet frames carry no origin point, so `build-sprites.py` places each frame by its bottom edge, centered. Kino's "what" frames are left-aligned instead, because its bubble sits to the right of the body (`LEFT` in the script). Microyeti's body still shifts a little when its bubble shows. Each pet's canvas is padded to the slot's 10:9 shape, so large pets (Pink Bean) draw smaller rather than squashed.
- **Adding pets.** Run `python3 mods/maple-agents/build-sprites.py <frames folder> [name]` on a folder of frames named `<animation>_<n>.png` (`move_0.png`, `what_3.png`, ...), or pass several folders to build them all. The folder name becomes the pet id ("Baby Nero" becomes `baby-nero`). For each status the script takes the first animation in its list with at least 3 frames; blocked tries what, hungry, cry, chat, angry. It needs Pillow. Each new folder under `sprites/` joins the pick.
- **Scrollbar.** A v83-sprite scrollbar can't drag. A `ScrollHandle` can't be set to an offset, and Herdr's `Scrollbar` doesn't pair with a list that has a handle. Herdr's thumb is translucent gray whatever the theme says, and it widens on hover in three steps, so a colored bar underneath doesn't stay aligned. Keep Herdr's bar.
- **Shared kit.** Edit `maple-chrome/maple.js`, then copy it into the other ten mods that carry it.
- **Sounds are personal.** Agent sounds are set in Herdr's `settings.json`, not the layout, so they apply to every layout. To use them, set `"sounds": { "enabled": true, "done": "mods/maple-chrome/sounds/quest-clear.mp3", "blocked": "mods/maple-chrome/sounds/party-invite.mp3" }` (paths are relative to Herdr's home).
- **Toast height.** Herdr gives notifications a fixed height and ignores an `overlay` height in the toast's `mod.json`. That is why the name bar sits under the portrait and the title and message get one line each.
- **Pipelines setup.** Link the helper onto your PATH (`ln -s ~/.config/herdr-app/mods/maple-pipelines/track ~/.local/bin/herdr-track`) and tell your Claude sessions about it, for example in `~/.claude/CLAUDE.md`: when asked to track a pipeline, run `herdr-track` in your own terminal, and clear it when done. `glab` must be logged in; from a mod's `exec` it uses its own stored login, and a `GITLAB_TOKEN` exported only in `~/.zshrc` does not reach it. `maple-status` shows and hides the `pipelines` block, because a hidden block is not drawn and could not show itself. A manual job can be a production deploy, which is why PLAY needs the second click.
- **Panel sizing.** `maple-spaces` runs `layout.resize` on the `spaces` node when its row count changes. `maple-yt-search` sets shared `yt.expanded` when it has results, a search, a message or a video starting, and `maple-yt-controls` sizes `yt-screen` from it (80px folded, 16:9 open).
- **Narrow sidebar.** The sidebar mods decide "narrow" by the `sidebar` node's width (under 160px), not by a flag.
- **YouTube player.** It needs `yt-dlp` and `mpv` on PATH. mpv draws Kitty graphics into the `yt-video` terminal. The loader in `play.py` sends the PNG frames in `maple-yt-controls/loader/<pet>/` (cut from the pets' `working.webp`). A full clear (ED 2) deletes Kitty images in Herdr, so the loader clears the screen before uploading and erases line by line afterwards. Herdr also ignores `c`/`r` scaling on these PNGs, so the pet shows at its own size. When that terminal ends, Herdr drops the `yt-video` block and the search shows again.
- **Panel colors vs terminal colors.** Herdr's theme colors serve both the terminals and any mod that calls `theme()`. To keep the cream panels readable with dark terminals, the maple mods call `panelTheme()` from `maple.js`, which overrides the ink and surface colors (`foreground`, `muted`, `dim`, `hover`, `selected`, ...) with the light-panel values. A shipped mod that reads `theme()` directly (palette, new-tab menu, dialogs) gets the dark grays. The pane frame's `background` takes `{image, fit}` like any node, and `terminal_opacity` below 1 lets it show through; a lighter terminal gray than `#2b2d33` makes the faint gray text hard to read over busy pictures.
- **Clone metadata.** The `cloned_from` entries in the mods' `mod.json` name the author's own earlier copies (`ayre-*`). They are only metadata.
- **Windows.** Herdr's renderer on Windows can't use Galmuri11 Spaced: it falls back to the UI font (Arial) whether the font loads from the mod folder or is installed in Windows, and renaming the family or cutting the file down doesn't help. `TEXT` in `maple.js` (and in `maple-tabs` and `maple-status`) is therefore DotGothic16 when `window().platform` is `windows`. DotGothic16 has no bold, so Herdr draws the bold agent names with a synthesized bold.

## Done when

- `herdr-app check` passes for each of the eleven `maple-*` mods, and `herdr-app status` shows `"errors": []` after `layout.switch {name: "maple"}`.
- The panel titles show in Silkscreen and the names in Galmuri11 Spaced, with visible space between letters (DotGothic16 on Windows).
- A working agent's pet walks and an idle one sleeps. A blocked agent shows its blocked animation and NEEDS YOU in red. Several agents show different pets.
- Resizing the sidebar below 160px turns spaces into letter blocks and agents into pet slots, and hides the YouTube panel. Widening it brings everything back.
- Searching "lofi" lists results with thumbnails, and clicking one plays it in the sidebar. The EXP gauge then advances and dragging it seeks.
- The header badge matches `herdr-app --version`.
- A background picture shows faded behind the dark terminals, and switching to another tab shows that tab's own picture.
- SHUFFLE changes the current tab's picture at once. BG OFF removes it and makes terminals opaque, and it stays off after a restart.
- An agent finishing posts an NPC-window notification with its pet showing hearts, and plays the quest-clear jingle (with `settings.json` set as in Watch out).
- Right-clicking a terminal opens the black and blue player menu titled TERMINAL.
- In a split tab, only the focused pane's header is blue with the pink edge.
- With CI/CD ON, `herdr-track <pipeline URL>` in a session makes its pipeline appear in the strip while that session is focused; clicking it shows the stages and job tiles, and `herdr-track --clear` brings back the hint.

# herdr-arix

Herdr layouts. Each folder is one layout with its own `layouts/`, `mods/` and `RECIPE.md`, so you can install either without the other.

- [arix](arix/): Herdr's main layout with a YouTube player in the left sidebar.
- [maple](maple/): a MapleStory pre-Big Bang (version 83) skin with animated pet tiles for agents and the YouTube player styled as the game's status bar.

## Install one

Copy a folder's `layouts/`, `mods/` and, for maple, `themes/` into Herdr's home (`~/.config/herdr-app`), check each mod, then switch to the layout. For maple on macOS or Linux:

```sh
h=~/.config/herdr-app
cp maple/layouts/maple.json "$h/layouts/"
cp maple/themes/maple.json "$h/themes/"
cp -R maple/mods/maple-* "$h/mods/"
for m in "$h"/mods/maple-*; do herdr-app check "$m"; done
herdr-app do layout.switch --name maple
herdr-app do app.theme --name maple   # loads the new fonts
```

Each folder's `RECIPE.md` lists what the layout needs (programs such as `yt-dlp` and `mpv`) and what to check after installing. Windows steps for arix are in [arix/README.md](arix/README.md).

The maple folder includes sprites from MapleStory's version 83 game files, which belong to Nexon.

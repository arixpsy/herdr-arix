# herdr-arix

Herdr layouts. Each folder is one layout with its own `layouts/`, `mods/` and `RECIPE.md`, so you can install either without the other.

- [arix](arix/): Herdr's main layout with a YouTube player in the left sidebar.
- [maple](maple/): a MapleStory pre-Big Bang (version 83) skin with animated pet tiles for agents, the YouTube player styled as the game's status bar, two strips above the status bar (merge requests as quest notice cards, GitLab pipelines as EXP gauges with their stages and jobs), a per-repo QUESTS board right of the panes, and a CLIPS tray of copied images.

## Maple

![Maple, with the CI/CD strip open on a running pipeline](maple/preview.png)

The same window with the CI/CD strip folded to its 30px gauge:

![Maple, with the CI/CD strip folded](maple/preview-folded.png)

The spaces, agents and sessions in these screenshots are made up for the demo. The merge requests are public pull requests from `cli/cli`, and the pipeline is a public `gitlab-org/gitlab-runner` pipeline.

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

For maple's strips and quest board, also link the `herdr-track`, `herdr-track-mr` and `herdr-quest` helpers onto your PATH as maple's `RECIPE.md` describes under Watch out.

Each folder's `RECIPE.md` lists what the layout needs (programs such as `yt-dlp` and `mpv`) and what to check after installing. Windows steps for arix are in [arix/README.md](arix/README.md).

The maple folder includes sprites from MapleStory's version 83 game files, which belong to Nexon.

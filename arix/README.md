# Arix

A Herdr layout with a YouTube player in the left sidebar and a restyled, square-cornered sidebar. See [RECIPE.md](RECIPE.md) for what it does and how to build it.

![Arix](preview.png)

## Install

1. **Install the programs the player runs.**
   - macOS: `brew install python mpv yt-dlp`
   - Windows (PowerShell):

     ```powershell
     winget install --id Python.Python.3.12 -e
     winget install --id yt-dlp.yt-dlp -e
     winget install --id shinchiro.mpv -e
     $u = [Environment]::GetEnvironmentVariable('Path', 'User')
     [Environment]::SetEnvironmentVariable('Path', "$u;C:\Program Files\MPV Player", 'User')
     ```

     The mpv installer doesn't add itself to PATH, which is what the last two lines do. Restart Herdr afterwards so it picks up the new PATH. Until then, `python` opens the Microsoft Store stub and the player does nothing.

2. **Copy the layout, the mods and the font into Herdr's home** (`~/.config/herdr-app`, or `%USERPROFILE%\.config\herdr-app` on Windows):

   ```sh
   git clone https://github.com/arixpsy/herdr-arix
   h=~/.config/herdr-app
   cp -R herdr-arix/arix/mods/* "$h/mods/"
   cp herdr-arix/arix/layouts/arix.json "$h/layouts/"
   mkdir -p "$h/fonts" && cp herdr-arix/arix/fonts/Michroma-Regular.ttf "$h/fonts/"
   for m in yt-search yt-controls ayre-spaces ayre-agents ayre-workspace-chrome; do herdr-app check "$h/mods/$m"; done
   herdr-app do layout.switch --name arix
   ```

   `herdr-app status` should then show `"errors": []`.

No terminal or shell startup snippet is needed. The player starts mpv itself when you pick a video.

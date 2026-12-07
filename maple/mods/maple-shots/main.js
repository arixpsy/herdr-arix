// The clipboard tray: a popup (the status bar's CLIPS button) with the last 8 images copied
// to the clipboard. Click one to paste it into the focused terminal as if dropped, drag one
// onto any pane, or × to forget it.
//
// maple-status keeps clipwatch.jxa (macOS) or clipwatch.ps1 (Windows) running; it saves each
// copied image as <ms>.png in the hidden ~/.config/herdr-app/.maple-shots folder. image() only
// loads from the app home, and a hidden folder doesn't reload mods.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, run, props, closeOverlay, appHome, checking, window, watchFolder } from "herdr";
import * as fs from "fs/promises";
import { M, TEXT, titleBar } from "./maple.js";

const HISTORY = ".maple-shots";
export const HEIGHT = 290;
const windows = () => window()?.platform === "windows";

const PS_THUMB = `param($s, $d)
Add-Type -AssemblyName System.Drawing
$i = [System.Drawing.Image]::FromFile($s)
$r = 300 / [Math]::Max($i.Width, $i.Height)
$b = New-Object System.Drawing.Bitmap $i, ([int]($i.Width * $r)), ([int]($i.Height * $r))
$b.Save($d, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose(); $i.Dispose()`;
const ps = (script, ...args) => exec("powershell", ["-NoProfile", "-Command", `& { ${script} }`, ...args]);

function ago(at) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default class Clips extends View {
  init(_props, cx) {
    this.clips = null; // null while loading
    this.error = null;
    if (checking()) return;
    this.dir = `${appHome()}/${HISTORY}`;
    // Reload whenever the watcher saves an image while the tray is open.
    cx.spawn(async (cx) => {
      await fs.mkdir(this.dir, { recursive: true });
      for (;;) {
        await this.load(cx);
        this.watch = watchFolder(this.dir);
        if (!(await this.watch).length) return; // cancelled: the tray closed
      }
    });
  }

  async close() {
    this.watch?.cancel();
  }

  /** The saved images, newest first, each with a 300px thumbnail (t-<ms>.png) made on first sight. */
  async load(cx) {
    try {
      const names = await fs.readdir(this.dir);
      const clips = names.filter((n) => /^\d+\.png$/.test(n)).map((n) => Number(n.slice(0, -4))).sort((a, b) => b - a)
        .map((at) => ({ at, path: `${this.dir}/${at}.png`, thumb: `t-${at}.png` }));
      for (const c of clips) {
        if (names.includes(c.thumb)) continue;
        const out = `${this.dir}/${c.thumb}`;
        if (windows()) await ps(PS_THUMB, c.path, out);
        else await exec("sips", ["-Z", "300", c.path, "--out", out]);
      }
      const keep = new Set(clips.map((c) => c.thumb));
      for (const n of names) if (n.startsWith("t-") && !keep.has(n)) await fs.unlink(`${this.dir}/${n}`).catch(() => {});
      this.clips = clips;
    } catch (e) {
      this.error = String(e?.message ?? e);
      this.clips = [];
    }
    cx.notify();
  }

  /** Puts the file on the clipboard and pastes it into the focused terminal, as a drop would. */
  async send(clip) {
    closeOverlay(props().overlay);
    // A copied file, not an image, so the watcher doesn't save this one again.
    if (windows()) await ps("param($p) Set-Clipboard -Path $p", clip.path);
    else await exec("osascript", ["-e", "on run argv", "-e", "set the clipboard to (POSIX file (item 1 of argv))", "-e", "end run", clip.path]);
    run("terminal.paste");
  }

  async forget(clip, cx) {
    await fs.unlink(clip.path).catch(() => {});
    await fs.unlink(`${this.dir}/${clip.thumb}`).catch(() => {});
    this.clips = this.clips.filter((c) => c !== clip);
    cx.notify();
  }

  tile(c, i) {
    return v_flex().id(`clip-${i}`).w(150).gap(3).cursor_pointer()
      .drag_paths([c.path])
      .tooltip("Click: paste into the focused terminal. Drag: drop on any pane.")
      .on_click((_e, cx) => cx.spawn(async () => this.send(c)))
      .child(div().relative().w(150).h(94).bg(M.field).border_1().border_color(M.grid).rounded(2).overflow_hidden()
        .flex().items_center().justify_center()
        .hover((st) => st.border_color(M.frameEdge))
        .child(image(`${HISTORY}/${c.thumb}`).max_w(148).max_h(92))
        .child(div().id(`forget-${i}`).absolute().top(3).right(3).size(16).rounded(2).bg("#000000a0")
          .flex().items_center().justify_center().text_color(M.white).text_size(11)
          .hover((st) => st.bg(M.red))
          .tooltip("Remove from the tray")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); cx.spawn(async (cx) => this.forget(c, cx)); })
          .child("×")))
      .child(div().font_family(TEXT).text_size(10).text_color(M.inkDim).child(ago(c.at)));
  }

  render() {
    const clips = this.clips;
    const note = (text, color = M.inkDim) => div().font_family(TEXT).text_size(11).text_color(color).child(text);
    const body = clips === null ? note("Loading…")
      : this.error ? note(this.error, M.red)
      : clips.length === 0 ? note("Copy an image (a screenshot to the clipboard) and it shows up here.")
      : v_flex().gap(8).children([0, 4].map((at) =>
          h_flex().gap(8).children(clips.slice(at, at + 4).map((c, i) => this.tile(c, at + i)))));
    // A fixed height: maple-status places the popup by its bottom edge, just above the status bar.
    return v_flex().w_full().h(HEIGHT).bg(M.frame)
      .child(titleBar("CLIPBOARD"))
      .child(v_flex().flex_1().mx(4).mb(4).p(8).bg(M.panel).border_1().border_color(M.white).rounded(2)
        .items_center().justify_center().child(body));
  }
}

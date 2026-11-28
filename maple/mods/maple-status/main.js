import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, theme, run, window, keys, layout, shared, setShared, appHome, checking } from "herdr";
import * as fs from "fs/promises";
import { button } from "./maple.js";
// Maple: the sidebar's spaced pixel font (mods/maple-chrome/fonts).
// Windows can't use Galmuri; see TEXT in maple-chrome/maple.js.
const TEXT = window()?.platform === "windows" ? "DotGothic16" : "Galmuri11 Spaced";

// The terminal panes' faded picture (one of maple-chrome/backgrounds/*), switched on and
// off and shuffled from the status bar. On/off is kept in shared "maple.background", so it
// survives restarts. With it off, terminals go back to fully opaque.
const DIR = "mods/maple-chrome/backgrounds";
const OPACITY = 0.6;

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const backgroundOn = () => shared("maple.background")?.on !== false;
const currentImage = () => find(layout(), "main")?.content?.pane?.background?.image ?? null;

// Put `image` behind the panes, or take the picture away with null.
function setBackground(image) {
  const tree = JSON.parse(JSON.stringify(layout()));
  const pane = find(tree, "main")?.content?.pane;
  if (!pane) return;
  if (image) {
    pane.background = { image, fit: "cover" };
    tree.terminal_opacity = OPACITY;
  } else {
    delete pane.background;
    tree.terminal_opacity = 1;
  }
  run("layout.set", { layout: tree });
}

// A random picture other than the one showing.
async function shuffle() {
  let names = [];
  try { names = (await fs.readdir(`${appHome()}/${DIR}`)).filter((n) => /\.(jpe?g|png)$/i.test(n)); } catch { return; }
  if (!names.length) return;
  const now = currentImage();
  const pool = names.length > 1 ? names.filter((n) => `${DIR}/${n}` !== now) : names;
  setBackground(`${DIR}/${pool[Math.floor(Math.random() * pool.length)]}`);
}

export default class WorkspaceStatus extends View {
  // Once per Herdr launch (globalThis outlives mod reloads, not the app): a fresh picture
  // if the background is on, none if it was switched off.
  init(_props, cx) {
    if (globalThis.__mapleBackground || checking()) return;
    globalThis.__mapleBackground = true;
    cx.spawn(async () => {
      if (backgroundOn()) await shuffle();
      else if (currentImage()) setBackground(null);
    });
  }

  toggleBackground(cx) {
    const on = !backgroundOn();
    setShared("maple.background", { on });
    if (on) cx.spawn(async () => { await shuffle(); });
    else setBackground(null);
  }

  // The palette key as actually bound, not a hardcoded one; without a
  // binding the hint stays useful ("commands") instead of lying.
  hint(t) {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key}  commands` : "commands";
  }

  render() {
    const t = theme();
    const space = spaces().find(s => s.active);
    const list = agents();
    const needs = list.filter(a => a.status === "blocked").length;
    const label = (icon, text) => h_flex().gap(6).items_center().child(svg(`mods/workspace-chrome/${icon}.svg`).size(13)).child(text);
    return h_flex().size_full().px(14).gap(16).items_center().bg(t.chrome).border_t(1).border_color(t.border).font_family(TEXT).text_size(11).text_color(t.muted)
      .child(label(space?.machine ? "server" : "monitor", space?.machine ?? "This computer"))
      .when(Boolean(space?.branch), el => el.child(label("branch", space.branch)))
      .child(h_flex().gap(6).items_center().child(div().size(6).rounded(3).bg(t.dim)).child(`${list.length} ${list.length === 1 ? "agent" : "agents"}`)
        .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`· ${needs} ${needs === 1 ? "needs" : "need"} you`))))
      .child(div().flex_1())
      .child(h_flex().gap(4).items_center()
        .child(button("bg-toggle", backgroundOn() ? "BG ON" : "BG OFF", { h: 18, w: 58 })
          .when(!backgroundOn(), (el) => el.opacity(0.6))
          .tooltip(backgroundOn() ? "Hide the background picture" : "Show a background picture")
          .on_click((_e, cx) => this.toggleBackground(cx)))
        .child(button("bg-shuffle", "SHUFFLE", { h: 18, w: 62, enabled: backgroundOn() })
          .tooltip("Another background picture")
          .when(backgroundOn(), (el) => el.on_click((_e, cx) => cx.spawn(async () => { await shuffle(); })))))
      .child(div().id("palette").text_color(t.dim).on_click(() => run("app.palette")).child(this.hint(t)));
  }
}

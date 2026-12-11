import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, theme, run, window, keys, layout, shared, setShared, appHome, checking, focused, terminals, openOverlay, exec, settings } from "herdr";
import * as fs from "fs/promises";
import { button, panelTheme } from "./maple.js";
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
// The CI/CD ON/OFF button: whether the pipelines strip may show at all (shared, kept across restarts).
const pipelinesOn = () => shared("maple.pipelines")?.on !== false;
// The MR ON/OFF button, the same for the merge requests strip (maple-mrs).
const mrsOn = () => shared("maple.mrs")?.on !== false;
// The QUESTS button: whether the quest board column (maple-quests) shows. On unless switched off.
const questsOn = () => shared("maple.quests")?.on !== false;
// Items left on the focused terminal's NOW quest (its maple.quest label, kept by herdr-quest), for the button.
function questsLeft() {
  const address = focused()?.terminal;
  const raw = address && terminals().find((x) => x.address === address)?.labels?.["maple.quest"];
  try { return JSON.parse(raw || "{}").left || 0; } catch { return 0; }
}
// AWAKE: off unless switched on.
const awakeOn = () => shared("maple.awake") === true;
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

// Each tab keeps its own picture, in shared "maple.tabBackgrounds" (tab id -> image path),
// so it survives restarts. A tab seen for the first time gets a random one.
const tabPictures = () => shared("maple.tabBackgrounds") ?? {};

function pick(names, avoid) {
  const pool = names.length > 1 ? names.filter((n) => `${DIR}/${n}` !== avoid) : names;
  return `${DIR}/${pool[Math.floor(Math.random() * pool.length)]}`;
}

export default class WorkspaceStatus extends View {
  init(_props, cx) {
    this.names = [];
    this.shownTab = null;
    if (checking()) return;
    cx.spawn(async (cx) => {
      try { this.names = (await fs.readdir(`${appHome()}/${DIR}`)).filter((n) => /\.(jpe?g|png)$/i.test(n)); } catch { this.names = []; }
      cx.notify();
    });
    cx.spawn(async () => this.watchClipboard());
    if (window()?.platform === "macos") cx.spawn(async () => this.syncAwake());
  }

  // AWAKE (macOS): caffeinate -s keeps the Mac running with the lid closed, on power only.
  // The shared flag is the switch; this starts or stops caffeinate to match it, also on start,
  // so the switch survives a restart. caffeinate -w ends with Herdr; its pid is in .maple-awake.pid.
  async syncAwake() {
    const sh = `f="$1"; p=$(cat "$f" 2>/dev/null)
alive() { [ -n "$p" ] && ps -p "$p" -o comm= | grep -q caffeinate; }
if [ "$2" = on ]; then alive || { nohup caffeinate -s -w $PPID >/dev/null 2>&1 & echo $! > "$f"; }
else alive && kill "$p"; rm -f "$f"; fi`;
    await exec("sh", ["-c", sh, "sh", `${appHome()}/.maple-awake.pid`, awakeOn() ? "on" : "off"]).catch(() => {});
  }

  // Keeps maple-shots' clipboard watcher running: it saves each copied image for the CLIPS tray.
  // The script exits by itself every 9.5 minutes (exec allows 10) and when a newer copy takes over.
  async watchClipboard() {
    const dir = `${appHome()}/.maple-shots`;
    await fs.mkdir(dir, { recursive: true });
    const script = `${appHome()}/mods/maple-shots/clipwatch.${window()?.platform === "windows" ? "ps1" : "jxa"}`;
    for (let quick = 0; quick < 3;) {
      const started = Date.now();
      await (window()?.platform === "windows"
        ? exec("powershell", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", script, dir], { timeout: 600000 })
        : exec("osascript", ["-l", "JavaScript", script, dir], { timeout: 600000 })).catch(() => {});
      quick = Date.now() - started < 10000 ? quick + 1 : 0; // give up after 3 quick failures in a row
    }
  }

  // Show the active tab's picture (or none while switched off). Runs from render, and only
  // acts when the tab or the picture it should show changes.
  syncBackground(tabId) {
    if (checking() || !this.names.length || !tabId) return;
    if (!backgroundOn()) {
      if (currentImage()) setBackground(null);
      this.shownTab = tabId;
      return;
    }
    let map = tabPictures();
    let image = map[tabId];
    if (!image || !this.names.some((n) => `${DIR}/${n}` === image)) {
      image = pick(this.names, currentImage());
      // Forget closed tabs while saving the new one.
      const open = new Set(spaces().flatMap((sp) => sp.tabs.map((tb) => tb.id)));
      map = Object.fromEntries(Object.entries(map).filter(([id]) => open.has(id)));
      map[tabId] = image;
      setShared("maple.tabBackgrounds", map);
    }
    this.shownTab = tabId;
    if (currentImage() !== image) setBackground(image);
  }

  // The pipelines strip (maple-pipelines) shows while CI/CD is ON, the MR strip (maple-mrs) while MR is ON, the quest
  // board (maple-quests) while QUESTS is on. It is toggled here because a hidden block isn't drawn and couldn't show itself again.
  syncPipelines() {
    if (checking()) return;
    for (const [id, want] of [["pipelines", pipelinesOn()], ["mrs", mrsOn()], ["quests", questsOn()]]) {
      const node = find(layout(), id);
      if (node && Boolean(node.hidden) === want) run(want ? "layout.show" : "layout.hide", { id });
    }
  }

  // SHUFFLE: a new picture for the active tab.
  shuffle(tabId) {
    if (!this.names.length || !tabId) return;
    const image = pick(this.names, currentImage());
    setShared("maple.tabBackgrounds", { ...tabPictures(), [tabId]: image });
    setBackground(image);
  }

  toggleBackground(tabId) {
    const on = !backgroundOn();
    setShared("maple.background", { on });
    if (!on) setBackground(null);
    else this.syncBackground(tabId);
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
    const t = panelTheme();
    const space = spaces().find(s => s.active);
    const tabId = space?.tabs?.find((tb) => tb.active)?.id ?? null;
    this.syncBackground(tabId);
    this.syncPipelines();
    const list = agents();
    const needs = list.filter(a => a.status === "blocked").length;
    const label = (icon, text) => h_flex().gap(6).items_center().child(svg(`mods/workspace-chrome/${icon}.svg`).size(13)).child(text);
    // A button's label with its pixel icon in front (maple-chrome/icons, drawn by build-icons.py).
    const iconned = (icon, text) => h_flex().gap(4).items_center().child(image(`mods/maple-chrome/icons/${icon}.png`).size(12).flex_none()).child(text);
    return h_flex().id("status-bar").size_full().px(14).gap(16).items_center()
      // Where the bar is in the window, for placing the CLIPS popup: a press anywhere on it
      // (the button's too) gives its top left, and its size gives the right end.
      .on_size_change((size) => { this.barSize = size; })
      .on_mouse_down("left", (e) => {
        const l = e.local_position;
        if (l && this.barSize) this.bar = { top: e.position.y - l.y, right: e.position.x - l.x + this.barSize.width };
      }).bg(t.chrome).border_t(1).border_color(t.border).font_family(TEXT).text_size(11).text_color(t.muted)
      .child(h_flex().gap(6).items_center().child(image(`mods/maple-chrome/icons/${space?.machine ? "remote" : "computer"}.png`).size(14)).child(space?.machine ?? "This computer"))
      .when(Boolean(space?.branch), el => el.child(label("branch", space.branch)))
      .child(h_flex().gap(6).items_center().child(div().size(6).rounded(3).bg(t.dim)).child(`${list.length} ${list.length === 1 ? "agent" : "agents"}`)
        .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`· ${needs} ${needs === 1 ? "needs" : "need"} you`))))
      .child(div().flex_1())
      // CLIPS (the clipboard image tray), QUESTS (the quest board, with the items left on the focused terminal's NOW quest), AWAKE (macOS), a divider, MR and CI/CD ON/OFF for the two strips, a divider, then the background buttons.
      .child(button("clips", iconned("clips", "CLIPS"), { h: 18 })
        .tooltip("Images you copied: click one to paste it into the focused terminal")
        // Opens 10px above the status bar and 10px from the window's right edge (the bar's right end).
        .on_click(() => {
          const z = settings().zoom ?? 1, w = 680, h = 290; // h: maple-shots' HEIGHT
          const at = this.bar ? { x: Math.max(8, this.bar.right - (w + 10) * z), y: this.bar.top - (h + 10) * z } : "pointer";
          openOverlay({ mod: "maple-shots", kind: "popup", at, width: w, height: h });
        }))
      .child((() => {
        const left = questsLeft();
        return button("quests-toggle", iconned("review", left ? `QUESTS ${left}` : "QUESTS"), { h: 18 })
          .when(!questsOn() && !left, (b) => b.opacity(0.6))
          .tooltip(`${questsOn() ? "Hide" : "Show"} the quest board${left ? ` (${left} left on this terminal's quest)` : ""}`)
          .on_click(() => setShared("maple.quests", { on: !questsOn() }));
      })())
      .when(window()?.platform === "macos", (el) => el.child(button("awake", iconned("awake", awakeOn() ? "AWAKE ON" : "AWAKE OFF"), { h: 18 })
        .when(!awakeOn(), (b) => b.opacity(0.6))
        .tooltip(awakeOn() ? "Let the Mac sleep again" : "Keep the Mac working with the lid closed (on power only)")
        .on_click((_e, cx) => { setShared("maple.awake", !awakeOn()); cx.spawn(async () => this.syncAwake()); })))
      .child(div().flex_none().w(1).h(16).bg("#7f93b8"))
      .child(h_flex().gap(4).items_center()
      .child(button("mr-toggle", iconned("mr", mrsOn() ? "MR ON" : "MR OFF"), { h: 18 })
        .when(!mrsOn(), (el) => el.opacity(0.6))
        .tooltip(mrsOn() ? "Hide the merge requests strip" : "Show the merge requests strip")
        .on_click(() => setShared("maple.mrs", { on: !mrsOn() })))
      .child(button("ci-toggle", iconned("cicd", pipelinesOn() ? "CI/CD ON" : "CI/CD OFF"), { h: 18 })
        .when(!pipelinesOn(), (el) => el.opacity(0.6))
        .tooltip(pipelinesOn() ? "Hide the pipelines strip" : "Show the pipelines strip")
        .on_click(() => setShared("maple.pipelines", { on: !pipelinesOn() }))))
      .child(div().flex_none().w(1).h(16).bg("#7f93b8"))
      .child(h_flex().gap(4).items_center()
        .child(button("bg-toggle", iconned("bg", backgroundOn() ? "BG ON" : "BG OFF"), { h: 18 })
          .when(!backgroundOn(), (el) => el.opacity(0.6))
          .tooltip(backgroundOn() ? "Hide the background picture" : "Show a background picture")
          .on_click(() => this.toggleBackground(tabId)))
        .child(button("bg-shuffle", "SHUFFLE", { h: 18, enabled: backgroundOn() })
          .tooltip("Another background picture")
          .when(backgroundOn(), (el) => el.on_click(() => this.shuffle(tabId)))))
      .child(div().id("palette").text_color(t.dim).on_click(() => run("app.palette")).child(this.hint(t)));
  }
}

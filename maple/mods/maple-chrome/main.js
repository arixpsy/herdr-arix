import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, appHome, checking } from "herdr";
import * as fs from "fs/promises";
import { M, PIXEL, button, gradient } from "./maple.js";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

const stop = (el) => el.on_mouse_down("left", (_e, cx) => cx.stop_propagation());

// The terminal panes' faded picture: one of backgrounds/*.jpg, picked at random once
// per Herdr launch (globalThis outlives mod reloads, not the app), different from last time.
function pickBackground(cx) {
  if (globalThis.__mapleBackground || checking()) return;
  globalThis.__mapleBackground = true;
  cx.spawn(async () => {
    const dir = "mods/maple-chrome/backgrounds";
    let names = [];
    try { names = (await fs.readdir(`${appHome()}/${dir}`)).filter((n) => /\.(jpe?g|png)$/i.test(n)); } catch { return; }
    const tree = JSON.parse(JSON.stringify(layout()));
    const pane = find(tree, "main")?.content?.pane;
    if (!pane || !names.length) return;
    const now = pane.background?.image;
    const pool = names.length > 1 ? names.filter((n) => `${dir}/${n}` !== now) : names;
    pane.background = { image: `${dir}/${pool[Math.floor(Math.random() * pool.length)]}`, fit: "cover" };
    run("layout.set", { layout: tree });
  });
}

export default class MapleChrome extends View {
  init(_props, cx) {
    if (!props()?.footer) pickBackground(cx);
  }

  icon(id, file, action) {
    return stop(div().id(id).size(22).flex_none().flex().items_center().justify_center().rounded(3)
      .bg("#ffffff55").border_1().border_color("#ffffff99").text_color("#2b3d5c")
      .hover((s) => s.bg("#ffffffaa")).on_click(action)
      .child(svg(`mods/maple-chrome/${file}.svg`).size(13)));
  }

  render() {
    const collapsed = narrow();
    const macRail = collapsed && window()?.platform === "macos";

    // Footer: glossy buttons in the style of the v83 status bar's MENU / SHOP buttons.
    if (props()?.footer) {
      const ready = Boolean(updates().app.ready);
      const bar = h_flex().relative().size_full().px(8).gap(6).items_center().justify_center()
        .border_t(1).border_color(M.white)
        .child(gradient(M.silver[0], M.silver[1]))
        .child(div().absolute().left(0).right(0).top("48%").h(1).bg("#ffffffcc"));
      if (collapsed) {
        return bar.flex_col().child(button("settings", "SET", { w: 48 }).on_click(() => run("app.settings")))
          .child(button("machine", "+", { w: 48 }).on_click(() => run("mod.open", { name: "machine-add" })));
      }
      return bar
        .child(button("settings", ready ? "SETTINGS ●" : "SETTINGS", { h: 26 }).flex_1().on_click(() => run("app.settings")))
        .child(button("machine", "+ MACHINE", { h: 26 }).flex_1().on_click(() => run("mod.open", { name: "machine-add" })))
        .child(button("commands", "COMMANDS", { kind: "shop", h: 26 }).flex_1().on_click(() => run("app.palette")));
    }

    // Header: the frame's blue band with a white-outlined pixel title, like the login sign.
    return h_flex().relative().size_full().pl(collapsed ? 6 : 12).pr(8).gap(6).items_center()
      .child(gradient(M.frame, M.frameDark))
      .child(div().absolute().left(0).right(0).top(0).h(1).bg("#ffffffaa"))
      .child(div().absolute().left(0).right(0).bottom(0).h(1).bg(M.frameEdge))
      .when(window()?.platform === "macos" && !window()?.fullscreen && !collapsed, (el) => el.pl(80))
      .when(!collapsed, (el) => el.child(h_flex().relative().flex_1().gap(7).items_center()
        .child(div().size(22).flex_none().rounded(4).bg(M.white).border_1().border_color(M.frameEdge).flex().items_center().justify_center()
          // The red leaf from the v83 login screen's MapleStory logo.
          .child(image("mods/maple-chrome/maple-leaf.png").size(17)))
        .child(div().font_family(PIXEL).font_bold().text_size(15).text_color(M.white).child("HERDR"))
        // The running Herdr's version, in the v83 login screen's yellow badge.
        .when(Boolean(updates().app.version), (el) => el.child(div().px(4).rounded(2).bg("#ffcc00").font_family(PIXEL).text_size(8).text_color("#553300").child(`v.${updates().app.version}`)))))
      .when(!collapsed, (el) => el.child(this.icon("search", "search", () => run("mod.open", { name: "picker" }))))
      .when(!macRail, (el) => el.child(this.icon("sidebar-toggle", "sidebar", toggleSidebar)));
  }
}

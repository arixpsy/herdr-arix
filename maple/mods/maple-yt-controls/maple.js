// Same file in every maple-* mod (mods cannot import across folders); edit maple-chrome/maple.js and copy it.
// MapleStory pre-Big Bang (v0.83, 2009) look, shared by the maple-* mods.
// Colors are sampled from the v83 UI.wz sprites: the Character Stat and Item
// Inventory windows, the status bar, its HP/MP/EXP gauges and the OK button.

import { div, svg, PathBuilder, Background } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { window as herdrWindow, theme, settings } from "herdr";

export const M = {
  frame: "#9fb2d2",     // window frame, periwinkle
  frameDark: "#7f93b8",
  frameEdge: "#557799", // 1px line outside the frame
  titleLine: "#8899bb",
  white: "#ffffff",
  panel: "#efede2",     // cream window body
  field: "#e2e0d2",     // stat field
  grid: "#ccccbb",
  ink: "#33332b",
  inkDim: "#7d7a6c",
  pink: "#cc5588",      // NAME/JOB/LEVEL tags
  olive: "#99aa33",     // STR/DEX/INT/LUK tags
  red: "#dd1111",       // the line under inventory tabs
  hp: ["#ff5544", "#dd0000"],
  mp: ["#33ccff", "#0066ee"],
  exp: ["#eeff00", "#99dd00"],
  gaugeOff: ["#556655", "#445544"],
  gaugeBack: "#1d2a1d", // the dark green box behind the gauges
  gaugeTop: "#33402f",
  btn: ["#4f9fe0", "#114488"], // MENU / OK blue
  btnHover: ["#66ccff", "#0a3a88"],
  btnEdge: "#002255",
  shop: ["#ee4444", "#991111"],
  silver: ["#f4f7f7", "#9fb7b7"], // status bar gloss
};

/**
 * The theme for the cream maple panels. The terminals can be dark (themes/maple.json),
 * so the sidebar, bars and headers take their ink and surface colors from here instead.
 */
export function panelTheme() {
  return {
    ...theme(),
    foreground: "#2e2c25", muted: "#5a5748", dim: "#8a8676",
    background: "#fbfaf3", popover: "#fbfaf3", surface: "#efede2", raised: "#f8f6ec",
    hover: "#e7e9e0", selected: "#ffffff", chrome: "#dfe5ef", border: "#7f93b8", input: "#557799",
  };
}

export const PIXEL = "Silkscreen";
// Body text: Galmuri11 with one extra pixel between letters (space-font.py made it).
// Herdr's renderer on Windows can't use Galmuri (it falls back to the UI font), so Windows gets DotGothic16.
export const TEXT = herdrWindow()?.platform === "windows" ? "DotGothic16" : "Galmuri11 Spaced";

const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();

/** A layer filling its (relative) parent with a gradient, top to bottom by default. */
export function gradient(from, to, angle = 180) {
  return window.paint_path(RECT(), Background.linear_gradient(angle, from, to)).absolute().top(0).left(0).size_full();
}

/** The white rounded title box every Maple window starts with ("ITEM INVENTORY"). */
export function titleBar(label, ...right) {
  return h_flex().flex_none().h(24).mx(4).mt(4).mb(3).px(7).gap(6).items_center()
    .bg(M.white).border_1().border_color(M.titleLine).rounded(4)
    .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(12).text_color("#222222").child(label))
    .children(right);
}

/** A small glossy blue button (MENU, OK); `kind: "shop"` makes it red. */
export function button(id, label, { kind = "blue", enabled = true, w, h = 20 } = {}) {
  const [a, b] = kind === "shop" ? M.shop : M.btn;
  const el = div().id(id).relative().flex_none().h(h).px(w ? 0 : 7).flex().items_center().justify_center()
    .rounded(3).border_1().border_color(M.btnEdge).overflow_hidden()
    .child(gradient(enabled ? a : "#a9b4c2", enabled ? b : "#6d7787"))
    .child(div().absolute().top(0).left(0).right(0).h("45%").bg("#ffffff2e"))
    .child(div().relative().font_family(PIXEL).text_size(9).text_color(enabled ? M.white : "#d8dde4").child(label));
  if (w) el.w(w);
  return enabled ? el.cursor_pointer().hover((s) => s.opacity(0.88)) : el;
}

/** A colored tag like the stat window's pink NAME / JOB labels. */
export function tag(label, color, size = 18) {
  return div().flex_none().size(size).rounded(2).flex().items_center().justify_center()
    .bg(color).border_1().border_color("#ffffff99")
    .font_family(PIXEL).text_size(9).text_color(M.white).child(label);
}

/**
 * A status-bar gauge: black-edged, filled with HP red, MP blue or EXP yellow-green,
 * with the faint graduation ticks of v83. `at` is 0..1.
 */
export function gauge(kind, at, h = 10) {
  const [a, b] = M[kind];
  const pct = `${Math.max(0, Math.min(1, at)) * 100}%`;
  const ticks = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) =>
    div().absolute().top(0).bottom(0).left(`${i * 10}%`).w(1).bg("#ffffff1c"));
  return div().relative().w_full().h(h).bg(M.gaugeBack).border_1().border_color("#000000").overflow_hidden()
    .child(div().absolute().left(0).top(0).bottom(0).w(pct).overflow_hidden()
      .child(gradient(a, b, 90))
      .child(div().absolute().top(0).left(0).right(0).h("40%").bg("#ffffff40")))
    .children(ticks);
}

// ---- scrolling: Herdr's own draggable bar. (A v83-sprite bar was tried: a ScrollHandle
// can't be set to an offset and Herdr's Scrollbar won't pair with a handled list, so it
// couldn't drag.)

/** Scroll state for one list: create in init(), pass to scrollArea() each render. */
export function scrollState() {
  return { handle: ScrollHandle.new() };
}

/** `area` (a v_flex holding `count` direct children) made to scroll. `id` must be unique in the mod. */
export function scrollArea(id, st, count, area) {
  const h = st.handle;
  // The bar draws over the area's right edge: while there is something to scroll,
  // rows keep 16px clear of it and the area stops 3px short of the panel edge.
  const scrolls = count > 1 && h.content_size().height > h.viewport_size().height + 1;
  return v_flex().flex_1().min_h(0).when(scrolls, (el) => el.pr(3))
    .child(area.id(id).flex_1().min_w(0).min_h(0).when(scrolls, (el) => el.pr(16)).overflow_y_scrollbar().mode("always").track_scroll(h)
      .on_scroll_wheel((_e, cx) => cx.notify()));
}

// ---- the bottom strips (maple-pipelines, maple-mrs)

/** A small round status mark in GitLab's meanings: success, failed, running, manual, canceled/skipped, else waiting. */
export function statusIcon(status) {
  const ring = (bg, mark, color = "#ffffff") => div().flex_none().size(14).rounded_full().bg(bg).flex().items_center().justify_center()
    .font_family(PIXEL).text_size(7).text_color(color).child(mark);
  if (status === "running") return svg("mods/workspace-chrome/spinner.svg").size(13).flex_none().text_color("#2a62c9").spin(900);
  if (status === "success") return ring("#3d9a4a", "\u2713");
  if (status === "failed") return ring("#dd1111", "\u00d7");
  if (status === "manual") return ring("#e07a00", "\u25b6");
  if (status === "canceled" || status === "skipped") return ring("#9aa3ad", "\u2013");
  return ring("#d6dbe6", "\u2022", "#6d7680");
}

/** The bottom strips' backdrop (maple-mrs, maple-pipelines): the terminals' dark gray. */
export function stripBackdrop() {
  return div().absolute().top(0).left(0).size_full().bg("#2b2d33");
}

// About one character of Galmuri11 Spaced at 11px, and how long each one-character step shows.
const NOTICE_CHAR_PX = 7;
const NOTICE_STEP_MS = 90;

/**
 * `text` crossing its box from the right edge to off the left, one character a frame, like
 * the game's scrolling notice bar. Native frames, so no timer redraws. `view` keeps the
 * measured width (as `noticeWidth`) and is re-rendered when it changes.
 */
export function notice(view, text) {
  const width = view.noticeWidth ?? 0;
  const pad = Math.max(1, Math.ceil(width / NOTICE_CHAR_PX));
  const line = "\u00a0".repeat(pad) + text.replaceAll(" ", "\u00a0");
  const frames = Array.from({ length: pad + text.length }, (_, k) => line.slice(k));
  return div().id("notice").relative().flex_1().min_w(0).h_full().overflow_hidden().flex().items_center()
    .on_size_change((size, cx) => {
      const w = size.width / (settings()?.zoom || 1); // window px, at the app's zoom
      if (Math.abs(w - width) > NOTICE_CHAR_PX) { view.noticeWidth = w; cx.notify(); }
    })
    .child(div().id(`notice-text-${pad}`).whitespace_nowrap().font_family(TEXT).text_size(11).text_color("#c8d0c8")
      .when(width > 0, (el) => el.frames(frames, NOTICE_STEP_MS)));
}

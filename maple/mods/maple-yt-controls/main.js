// Play/pause, stop, a draggable seek bar and volume for the sidebar YouTube player.
// Talks to its mpv through mpvctl.py, which uses mpv's IPC socket (a named pipe on Windows).
// It also runs the yt-screen stack above it: the yt-search panel, or the video
// while mpv draws frames for it, always 16:9 of the sidebar's width.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, appHome, theme, shared, setShared, window, run, layout, settings } from "herdr";
import { M, PIXEL, button, gauge, gradient } from "./maple.js";

const CTL = () => `${appHome()}/mods/maple-yt-controls/mpvctl.py`;
// Windows installs Python as python; its python3 is a Microsoft Store stub.
const PYTHON = () => (window().platform === "windows" ? "python" : "python3");

function clock(sec) {
  if (sec == null || !isFinite(sec)) return "--:--";
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const SCREEN = "yt-screen";
// yt-screen's height while folded: the YOUTUBE title box and the search box.
const FOLDED = 80;
// The sidebar's rail goes by its width, as in the other sidebar mods.
const narrow = () => (findNode(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

function findNode(node, id) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function fraction(e) {
  if (!e.bounds || !e.local_position) return null;
  return Math.min(1, Math.max(0, e.local_position.x / e.bounds.width));
}

export default class YtControls extends View {
  init(_props, cx) {
    this.state = {};
    // The bar being held ("seek" or "volume") and where, 0..1.
    this.drag = null;
    // The yt-screen child last selected, and the sidebar width in logical px.
    this.shown = null;
    this.width = null;
    // Poll mpv every 500 ms while it runs or a video is starting (maple-yt-search sets
    // shared "yt.wake"); otherwise every 4 s, so an idle player costs almost nothing.
    this.tick = 0;
    cx.timer.every(500, (cx) => {
      const busy = this.state.volume != null || Date.now() - (shared("yt.wake") ?? 0) < 30000;
      if (busy || this.tick++ % 8 === 0) this.call(cx, ["state"]);
    });
  }

  // Show the video only while mpv draws into the yt-video terminal (vo "kitty");
  // the window and audio modes keep the search in view.
  // Minimized (shared "yt.minimized") keeps the search in view while the video plays on.
  showScreen() {
    const want = this.hasVideo() && !shared("yt.minimized") ? "yt-video" : "yt-search";
    if (want === this.shown) return;
    this.shown = want;
    run("layout.select", { stack: SCREEN, child: want });
  }

  hasVideo() {
    return this.state.duration != null && this.state.vo === "kitty" && Boolean(findNode(layout(), "yt-video"));
  }

  // A narrow sidebar has no room for search or video: hide yt-screen until it widens.
  // The sound keeps playing and these controls stay.
  syncScreen() {
    const node = findNode(layout(), SCREEN);
    if (!node) return;
    const want = narrow();
    if (Boolean(node.hidden) !== want) run(want ? "layout.hide" : "layout.show", { id: SCREEN });
  }

  // Keep yt-screen at 16:9 of the sidebar width, undoing any drag of its border.
  // While nothing plays and the search shows no results, fold it to its title and search
  // box (maple-yt-search sets shared "yt.expanded"), so the agents list gets the room.
  fitScreen() {
    if (!this.width || narrow()) return;
    const zoom = Number(settings().zoom) || 1;
    const open = shared("yt.expanded") || this.shown === "yt-video";
    const px = open ? Math.round((this.width / zoom) * 9 / 16) : FOLDED;
    const now = findNode(layout(), SCREEN)?.size?.px;
    if (now != null && Math.abs(now - px) < 1) return;
    run("layout.resize", { id: SCREEN, px });
  }

  call(cx, args) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec(PYTHON(), ["-B", CTL(), ...args]);
        this.state = JSON.parse(r.stdout || "{}");
      } catch {
        this.state = {};
      }
      // Redraw only when mpv's state changed: every redraw repaints the whole window.
      const seen = JSON.stringify(this.state);
      const changed = seen !== this.seen;
      this.seen = seen;
      // yt-search reads this to clear its loading row.
      const playing = this.state.duration != null;
      if (shared("yt.playing") !== playing) setShared("yt.playing", playing);
      if (!playing && shared("yt.minimized")) setShared("yt.minimized", false);
      // Loop (shared "yt.loop") outlives each mpv, so a new video picks it up.
      const loop = this.state.loop != null && this.state.loop !== false && this.state.loop !== "no";
      if (playing && loop !== Boolean(shared("yt.loop"))) this.call(cx, ["loop", shared("yt.loop") ? "on" : "off"]);
      this.showScreen();
      this.syncScreen();
      this.fitScreen();
      if (changed) cx.notify();
    });
  }

  commit(cx) {
    const d = this.drag;
    this.drag = null;
    if (d?.bar === "seek" && this.state.duration) {
      this.state.time = d.at * this.state.duration;
      this.call(cx, ["seek", String(this.state.time)]);
    } else if (d?.bar === "volume") {
      this.state.volume = Math.round(d.at * 100);
      this.call(cx, ["volume", String(this.state.volume)]);
    }
    cx.notify();
  }

  // A draggable status-bar gauge: seek is EXP yellow-green, volume MP blue.
  bar(kind, name, value, enabled, label) {
    const at = this.drag?.bar === name ? this.drag.at : value;
    return div().id(`yt-${name}`).relative().h(14).flex().items_center()
      .when(enabled, (el) => el.cursor_pointer()
        .on_mouse_down("left", (e, cx) => { this.drag = { bar: name, at: fraction(e) ?? at }; cx.notify(); })
        .on_mouse_move((e, cx) => {
          if (this.drag?.bar !== name) return;
          this.drag.at = fraction(e) ?? this.drag.at;
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.commit(cx)))
      .child(gauge(enabled ? kind : "gaugeOff", enabled ? at : 0, 14))
      .when(Boolean(label), (el) => el.child(div().absolute().left(0).right(0).top(0).bottom(0).flex().items_center().justify_center()
        .font_family(PIXEL).text_size(8).text_color(M.white).child(label)));
  }

  button(id, label, enabled, args) {
    return button(id, label, { enabled, w: 26, h: 18 })
      .when(enabled, (el) => el.on_click((_e, cx) => this.call(cx, args)));
  }

  toggleLoop(cx) {
    const on = !shared("yt.loop");
    setShared("yt.loop", on);
    if (this.state.duration != null) this.call(cx, ["loop", on ? "on" : "off"]);
  }

  render(cx) {
    const { title, pause, time, duration, volume, mute } = this.state;
    const live = duration != null;
    const connected = volume != null;
    const seekAt = live && duration ? (time ?? 0) / duration : 0;
    const shown = this.drag?.bar === "seek" && duration ? this.drag.at * duration : time;
    const vol = this.drag?.bar === "volume" ? Math.round(this.drag.at * 100) : Math.round(volume ?? 0);
    const pct = live && duration ? `[${((shown ?? 0) / duration * 100).toFixed(2)}%]` : "";

    if (narrow()) {
      // Narrow: play/pause and stop, then the seek and volume gauges.
      return v_flex().id("yt-controls").relative().size_full().px(4).py(6).gap(6).items_center()
        .border_t(1).border_color(M.white)
        .on_mouse_down_out((_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
        .child(gradient(M.silver[0], M.silver[1]))
        .child(h_flex().relative().gap(4).justify_center()
          .child(this.button("yt-toggle", pause === false ? "II" : "▶", live, ["toggle"]))
          .child(this.button("yt-stop", "■", live, ["stop"])))
        .child(this.bar("exp", "seek", seekAt, live, "").w_full())
        .child(this.bar("mp", "volume", vol / 100, connected, "").w_full());
    }

    return v_flex().id("yt-controls").relative().size_full().px(6).py(5).gap(4)
      .border_t(1).border_color(M.white)
      .on_size_change((size) => {
        if (size.width === this.width) return;
        this.width = size.width;
        this.fitScreen();
      })
      .on_mouse_down_out((_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
      .child(gradient(M.silver[0], M.silver[1]))
      .child(div().absolute().left(0).right(0).top("50%").h(1).bg("#ffffffcc"))
      // The dark box with the LV. plate: here the play state, then the title.
      .child(h_flex().relative().flex_1().min_h(0).px(4).gap(6).items_center().rounded(4)
        .border_1().border_color("#000000").overflow_hidden()
        .child(gradient(M.gaugeTop, M.gaugeBack))
        .child(h_flex().relative().flex_none().h(16).px(5).gap(4).items_center().rounded(3).bg("#111111")
          .child(div().font_family(PIXEL).font_bold().text_size(9).text_color(M.white).child(live ? (pause ? "II" : "LV.") : "LV."))
          .child(div().font_family(PIXEL).font_bold().text_size(10).text_color("#ffcc00").child(clock(shown))))
        .child(div().relative().flex_1().min_w(0).truncate().text_size(11).text_color(live ? M.white : "#9aa79a")
          .when(!live, (el) => el.font_family(PIXEL).text_size(8.5))
          .child(live ? (title ?? "") : "NOTHING PLAYING"))
        .child(div().relative().flex_none().font_family(PIXEL).text_size(8).text_color("#c8d0c8").child(live ? clock(duration) : ""))
        .when(this.hasVideo(), (el) => el.child(button("yt-min", shared("yt.minimized") ? "▴" : "▾", { w: 18, h: 16 })
          .tooltip(shared("yt.minimized") ? "Show the video" : "Minimize the video")
          .on_click(() => { setShared("yt.minimized", !shared("yt.minimized")); this.showScreen(); this.fitScreen(); }))))
      .child(h_flex().relative().gap(4).items_center()
        .child(this.button("yt-toggle", pause === false ? "II" : "▶", live, ["toggle"]))
        .child(this.button("yt-stop", "■", live, ["stop"]))
        .child(div().flex_none().w(26).whitespace_nowrap().font_family(PIXEL).font_bold().text_size(8).text_color("#334433").child("EXP"))
        .child(this.bar("exp", "seek", seekAt, live, pct).flex_1()))
      .child(h_flex().relative().gap(4).items_center()
        .child(this.button("yt-mute", mute ? "x" : "♪", connected, ["mute"]))
        .child(button("yt-loop", "↻", { kind: shared("yt.loop") ? "shop" : "blue", w: 26, h: 18 })
          .tooltip(shared("yt.loop") ? "Loop: on" : "Loop: off")
          .on_click((_e, cx) => this.toggleLoop(cx)))
        .child(div().flex_none().w(26).whitespace_nowrap().font_family(PIXEL).font_bold().text_size(8).text_color("#223366").child("MP"))
        .child(this.bar("mp", "volume", vol / 100, connected, connected ? `${vol} / 100` : "").flex_1()));
  }
}

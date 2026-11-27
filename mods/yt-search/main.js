// The sidebar YouTube player's search: a query box, then results with
// thumbnails; clicking one plays it. search.py and play.py in yt-controls do
// the work. In sidebar mode play.py starts mpv in a terminal, which this mod
// puts in the yt-screen stack as the yt-video block. Herdr drops that block
// when the terminal ends; this copy stays alive in between.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, appHome, home, theme, window, shared, readTextFile, layout, run } from "herdr";

const PY = (name) => `${appHome()}/mods/yt-controls/${name}`;
// Windows installs Python as python; its python3 is a Microsoft Store stub.
const PYTHON = () => (window().platform === "windows" ? "python" : "python3");
const MODES = ["sidebar", "window", "audio"];
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const URL = /^https?:\/\//i;

// Put terminal `address` in the yt-screen stack as its yt-video child and show it.
function showTerminal(address) {
  const tree = JSON.parse(JSON.stringify(layout()));
  const find = (n) => n.id === "yt-screen" ? n : (n.children ?? []).map(find).find(Boolean);
  const stack = find(tree);
  if (!stack) return;
  stack.children = stack.children.filter((c) => c.id !== "yt-video")
    .concat({ id: "yt-video", type: "block", content: { terminal: address } });
  stack.active = "yt-video";
  run("layout.set", { layout: tree });
}

export default class YtSearch extends View {
  init(_props, cx) {
    this.input = InputState.new({ placeholder: "Search YouTube or paste a URL" });
    this.input.on("submit", (_e, cx) => this.submit(cx));
    this.focused = false;
    this.input.on("focus", (_e, cx) => { this.focused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.focused = false; cx.notify(); });
    this.mode = "sidebar";
    this.results = [];
    this.searching = false;
    this.message = null;
    // The video being started, until mpv reports it or play.py reports an error.
    this.starting = null;
    cx.timer.every(1000, (cx) => this.watchStart(cx));
  }

  submit(cx) {
    const q = this.input.value().trim();
    if (!q) return;
    if (URL.test(q)) return this.play(cx, { id: q, url: q, title: q });
    this.searching = true;
    this.message = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await exec(PYTHON(), ["-B", PY("search.py"), q], { timeout: 60000 });
        const data = JSON.parse(r.stdout || "{}");
        if (Array.isArray(data)) {
          this.results = data;
        } else {
          this.results = [];
          this.message = data.error ?? "No results";
        }
      } catch (e) {
        this.message = `Search failed: ${String(e?.message ?? e).slice(0, 160)}`;
      }
      this.searching = false;
      cx.notify();
    });
  }

  play(cx, item) {
    this.starting = { id: item.id, since: Date.now() };
    this.message = null;
    cx.notify();
    const url = item.url ?? `https://www.youtube.com/watch?v=${item.id}`;
    cx.spawn(async (cx) => {
      try {
        const r = await exec(PYTHON(), ["-B", PY("play.py"), url, this.mode], { timeout: 15000 });
        const { terminal } = JSON.parse(r.stdout || "{}");
        if (terminal) showTerminal(terminal);
      } catch (e) {
        this.starting = null;
        this.message = `Couldn't start mpv: ${String(e?.message ?? e).slice(0, 160)}`;
        cx.notify();
      }
    });
  }

  // Clear "starting" once mpv plays, or show play.py's error if every stream failed.
  watchStart(cx) {
    if (!this.starting) return;
    if (shared("yt.playing") && Date.now() - this.starting.since > 1500) {
      this.starting = null;
      cx.notify();
      return;
    }
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(`${home()}/.cache/ytplayer/error.txt`);
        if (text && this.starting) {
          this.starting = null;
          this.message = text.trim().split("\n").pop();
          cx.notify();
        }
      } catch { /* no error file: still loading */ }
    });
  }

  row(t, r) {
    const loading = this.starting?.id === r.id;
    const meta = [r.channel, r.duration || "LIVE"].filter(Boolean).join(" · ");
    return h_flex().id(`yt-r-${r.id}`).relative().flex_none().h(46).px(8).gap(9).items_center()
      .cursor_pointer().hover((s) => s.bg(t.hover))
      .when(loading, (el) => el.bg(t.selected).child(div().absolute().left(0).top(6).bottom(6).w(2).bg(t.accent)))
      .on_click((_e, cx) => this.play(cx, r))
      .child(div().flex_none().w(60).h(34).bg("#000000").border_1().border_color(t.border)
        .when(Boolean(r.thumb), (el) => el.child(image(r.thumb).size_full())))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().truncate().text_size(12).text_color(t.foreground).child(r.title))
        .child(h_flex().gap(6).items_center()
          .when(loading, (el) => el.child(div().text_size(10).text_color(t.accent).frames(SPIN, 90)))
          .child(div().truncate().font_family("JetBrains Mono").text_size(10)
            .text_color(loading ? t.accent : t.dim).child(loading ? "LOADING" : meta))));
  }

  body(t) {
    const center = (child) => v_flex().flex_1().items_center().justify_center().px(14).child(child);
    if (this.searching) {
      return center(h_flex().gap(8).items_center().text_color(t.dim)
        .child(div().text_size(12).text_color(t.accent).frames(SPIN, 90))
        .child(div().font_family("Michroma").text_size(9).child("SEARCHING")));
    }
    if (!this.results.length) {
      return center(div().text_center().text_size(11.5).text_color(this.message ? t.blocked : t.dim)
        .child(this.message ?? "Type a search and press Enter"));
    }
    return v_flex().id("yt-results").flex_1().min_h(0).overflow_y_scrollbar()
      .when(Boolean(this.message), (el) => el.child(div().px(10).py(4).text_size(11).text_color(t.blocked).child(this.message)))
      .children(this.results.map((r) => this.row(t, r)));
  }

  render() {
    const t = theme();
    return v_flex().id("yt-search").size_full().min_h(0)
      .child(h_flex().flex_none().h(34).px(8).gap(6).items_center().border_b(1).border_color(t.border)
        .child(div().flex_none().text_size(12).text_color(this.focused ? t.accent : t.dim).child("⌕"))
        .child(Input.new(this.input).flex_1().h(26).px(4).text_size(12).text_color(t.foreground)
          .border_b(1).border_color(this.focused ? t.accent : t.dim + "00"))
        .child(div().id("yt-mode").flex_none().px(5).h(18).flex().items_center()
          .border_1().border_color(t.input).cursor_pointer().hover((s) => s.bg(t.hover))
          .font_family("Michroma").text_size(8).text_color(t.muted)
          .on_click((_e, cx) => { this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]; cx.notify(); })
          .child(this.mode.toUpperCase())))
      .child(this.body(t));
  }
}

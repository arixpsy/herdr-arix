// The sidebar YouTube player's search: a query box, then channels and videos with
// thumbnails; clicking a video plays it, clicking a channel lists its videos and
// live streams (Esc or the back arrow returns to the search). search.py and play.py in maple-yt-controls do
// the work. In sidebar mode play.py starts mpv in a terminal, which this mod
// puts in the yt-screen stack as the yt-video block. Herdr drops that block
// when the terminal ends; this copy stays alive in between.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, appHome, home, theme, window, shared, readTextFile, layout, run, setShared, props as modProps } from "herdr";
import { M, PIXEL, TEXT, titleBar, gradient, scrollState, scrollArea, panelTheme } from "./maple.js";

const PY = (name) => `${appHome()}/mods/maple-yt-controls/${name}`;
// Windows installs Python as python; its python3 is a Microsoft Store stub.
const PYTHON = () => (window().platform === "windows" ? "python" : "python3");
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const URL = /^https?:\/\//i;
// A channel's page (not a video): opens the channel view instead of playing.
const CHANNEL_URL = /youtube\.com\/(@[^/?#]+|channel\/[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/i;
const TABS = [["videos", "VIDEOS"], ["streams", "LIVE"]];

// 15800000 as "15.8M", 844000 as "844K".
function count(n) {
  if (!n) return "";
  for (const [v, s] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) {
    if (n >= v) return `${(n / v).toFixed(n >= v * 100 ? 0 : 1).replace(/\.0$/, "")}${s}`;
  }
  return String(n);
}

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
    const props = modProps() ?? {};
    this.list = scrollState();
    this.input = InputState.new({ placeholder: "Search videos and channels, or paste a URL" });
    this.input.on("submit", (_e, cx) => this.submit(cx));
    this.focused = false;
    this.input.on("focus", (_e, cx) => { this.focused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.focused = false; cx.notify(); });
    this.results = [];
    this.channels = [];
    // The open channel: {ref, info, tab, videos, loading, message}; null shows the search.
    this.channel = null;
    this.channelList = scrollState();
    // Bumped on every channel load, so a slow answer for an older one is dropped.
    this.loadId = 0;
    this.searching = false;
    this.message = null;
    // The video being started, until mpv reports it or play.py reports an error.
    this.starting = null;
    cx.timer.every(1000, (cx) => this.watchStart(cx));
    // Preview copies (a tab with props {query} or {channel}) render a search or channel
    // without typing, and leave the sidebar's shared yt.expanded alone.
    this.preview = Boolean(props?.query || props?.channel);
    if (props?.query) { this.input.set_value(props.query); this.submit(cx); }
    if (props?.channel) this.openChannel(cx, { id: props.channel }, props.tab ?? "videos");
  }

  submit(cx) {
    const q = this.input.value().trim();
    if (!q) return;
    if (URL.test(q) && CHANNEL_URL.test(q)) return this.openChannel(cx, { url: q });
    if (URL.test(q)) return this.play(cx, { id: q, url: q, title: q });
    this.searching = true;
    this.message = null;
    this.channel = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await exec(PYTHON(), ["-B", PY("search.py"), q], { timeout: 60000 });
        const data = JSON.parse(r.stdout || "{}");
        this.results = data.videos ?? [];
        this.channels = data.channels ?? [];
        if (data.error) this.message = data.error;
      } catch (e) {
        this.message = `Search failed: ${String(e?.message ?? e).slice(0, 160)}`;
      }
      this.searching = false;
      cx.notify();
    });
  }

  // Show a channel's videos (or its live streams with tab "streams").
  openChannel(cx, c, tab = "videos") {
    const id = ++this.loadId;
    const ref = c.id || c.url;
    const prev = this.channel?.ref === ref ? this.channel : null;
    this.channel = { ref, info: prev?.info ?? c, tab, videos: [], loading: true, message: null };
    cx.notify();
    cx.spawn(async (cx) => {
      const ch = this.channel;
      try {
        const r = await exec(PYTHON(), ["-B", PY("search.py"), "--channel", ref, tab], { timeout: 60000 });
        const data = JSON.parse(r.stdout || "{}");
        if (id !== this.loadId) return;
        if (data.error) ch.message = data.error;
        // Search knows the subscriber count; a channel's own page doesn't report it.
        if (data.channel) ch.info = { ...data.channel, subscribers: data.channel.subscribers ?? ch.info.subscribers };
        ch.videos = data.videos ?? [];
        if (!ch.videos.length && !ch.message) ch.message = tab === "streams" ? "No live streams" : "No videos";
      } catch (e) {
        if (id !== this.loadId) return;
        ch.message = `Couldn't load the channel: ${String(e?.message ?? e).slice(0, 160)}`;
      }
      ch.loading = false;
      cx.notify();
    });
  }

  // From a channel back to the search results.
  back(cx) {
    this.loadId++;
    this.channel = null;
    cx.notify();
  }

  // Back to the folded search box: drop results and errors.
  clear(cx) {
    this.loadId++;
    this.channel = null;
    this.results = [];
    this.channels = [];
    this.message = null;
    this.input.set_value("");
    cx.notify();
  }

  play(cx, item) {
    this.starting = { id: item.id, since: Date.now() };
    // Wakes maple-yt-controls' fast poll while mpv starts.
    setShared("yt.wake", Date.now());
    setShared("yt.minimized", false);
    this.message = null;
    cx.notify();
    const url = item.url ?? `https://www.youtube.com/watch?v=${item.id}`;
    cx.spawn(async (cx) => {
      try {
        const r = await exec(PYTHON(), ["-B", PY("play.py"), url, "sidebar"], { timeout: 15000 });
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

  // A result: the thumbnail in an inventory slot, then title and channel.
  row(t, r) {
    const loading = this.starting?.id === r.id;
    const meta = [r.channel, r.duration || "LIVE"].filter(Boolean).join(" · ");
    return h_flex().id(`yt-r-${r.id}`).relative().flex_none().h(48).px(6).gap(8).items_center()
      .border_b(1).border_color(M.grid)
      .cursor_pointer().hover((s) => s.bg("#f9f7ee"))
      .when(loading, (el) => el.bg(t.selected).child(div().absolute().left(0).top(0).bottom(0).w(3).bg(M.pink)))
      .on_click((_e, cx) => this.play(cx, r))
      .child(div().flex_none().w(62).h(38).p(2).bg(M.field).border_1().border_color(M.grid).rounded(2)
        .child(div().size_full().bg("#000000").when(Boolean(r.thumb), (el) => el.child(image(r.thumb).size_full()))))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().truncate().font_family(TEXT).text_size(12).text_color(M.ink).child(r.title))
        .child(loading
          ? h_flex().gap(6).items_center()
            .child(div().relative().w(40).h(7).bg(M.gaugeBack).border_1().border_color("#000000").overflow_hidden()
              .child(div().absolute().left(0).top(0).bottom(0).w(4).overflow_hidden().child(gradient(M.exp[0], M.exp[1], 90))
                .loop("width", { from: 2, to: 38, period: 1200 })))
            .child(div().font_family(PIXEL).text_size(8).text_color(M.pink).child("LOADING"))
          : div().truncate().font_family(TEXT).text_size(12).text_color(M.inkDim).child(meta)));
  }

  // A channel: its round avatar in an inventory slot, name, handle and subscribers.
  channelRow(c) {
    const meta = [c.handle, c.subscribers ? `${count(c.subscribers)} subscribers` : ""].filter(Boolean).join(" · ");
    return h_flex().id(`yt-c-${c.id}`).flex_none().h(48).px(6).gap(8).items_center()
      .border_b(1).border_color(M.grid)
      .cursor_pointer().hover((s) => s.bg("#f9f7ee"))
      .on_click((_e, cx) => this.openChannel(cx, c))
      .child(div().flex_none().w(62).h(38).flex().items_center().justify_center()
        .child(div().size(38).p(2).bg(M.field).border_1().border_color(M.grid).rounded_full()
          .child(c.thumb ? image(c.thumb).size_full().rounded_full() : div().size_full().rounded_full().bg(M.frame))))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().truncate().font_family(TEXT).text_size(12).text_color(M.ink).child(c.title))
        .child(div().truncate().font_family(TEXT).text_size(12).text_color(M.inkDim).child(meta || "Channel")))
      .child(div().flex_none().pr(2).font_family(PIXEL).text_size(10).text_color(M.inkDim).child(">"));
  }

  // A small pink section label, like the stat window's tags.
  section(label) {
    return h_flex().flex_none().h(20).px(6).items_center().border_b(1).border_color(M.grid)
      .child(div().font_family(PIXEL).text_size(8).text_color(M.pink).child(label));
  }

  // The open channel: back arrow and name, VIDEOS / LIVE tabs, then its videos.
  channelView(t) {
    const ch = this.channel;
    const header = h_flex().flex_none().h(30).mx(4).mb(2).px(4).gap(6).items_center()
      .child(div().id("yt-back").flex_none().px(4).py(2).rounded(2).cursor_pointer()
        .font_family(PIXEL).text_size(10).text_color(M.inkDim).hover((s) => s.text_color(M.ink).bg(M.white))
        .tooltip("Back to the search (Esc)")
        .on_click((_e, cx) => this.back(cx))
        .child("<"))
      .when(Boolean(ch.info.thumb), (el) => el.child(image(ch.info.thumb).flex_none().size(22).rounded_full()))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().font_family(TEXT).text_size(12).text_color(M.ink).child(ch.info.title || "Channel"))
        .when(Boolean(ch.info.subscribers), (el) => el.child(
          div().truncate().font_family(TEXT).text_size(10).text_color(M.inkDim).child(`${count(ch.info.subscribers)} subscribers`))));
    // The v83 inventory's tabs: the open one white, the rest field-colored, over a red line.
    const tabs = h_flex().flex_none().h(18).mx(4).px(4).gap(2).items_end().border_b(1).border_color(M.red)
      .children(TABS.map(([key, label]) => {
        const on = ch.tab === key;
        return div().id(`yt-tab-${key}`).flex_none().h(on ? 17 : 15).px(8).flex().items_center()
          .bg(on ? M.white : M.field).border_1().border_b(0).border_color(on ? M.titleLine : M.grid).rounded_t(3)
          .font_family(PIXEL).text_size(8).text_color(on ? M.ink : M.inkDim)
          .when(!on, (el) => el.cursor_pointer().hover((s) => s.text_color(M.ink))
            .on_click((_e, cx) => this.openChannel(cx, ch.info, key)))
          .child(label);
      }));
    const center = (child) => v_flex().flex_1().items_center().justify_center().px(14).child(child);
    let list;
    if (ch.loading) {
      list = center(h_flex().gap(8).items_center()
        .child(div().text_size(12).text_color(M.pink).frames(SPIN, 90))
        .child(div().font_family(PIXEL).text_size(9).text_color(M.inkDim).child("LOADING...")));
    } else if (!ch.videos.length) {
      list = center(div().text_center().font_family(TEXT).text_size(12).text_color(M.red).child(ch.message));
    } else {
      const rows = ch.videos.map((r) => this.row(t, r));
      list = v_flex().flex_1().min_h(0).pr(2).pb(2)
        .child(scrollArea(`yt-ch-${ch.tab}`, this.channelList, rows.length, v_flex().children(rows)));
    }
    return v_flex().flex_1().min_h(0).child(header).child(tabs).child(list);
  }

  body(t) {
    if (this.channel) return this.channelView(t);
    const center = (child) => v_flex().flex_1().items_center().justify_center().px(14).child(child);
    if (this.searching) {
      return center(h_flex().gap(8).items_center()
        .child(div().text_size(12).text_color(M.pink).frames(SPIN, 90))
        .child(div().font_family(PIXEL).text_size(9).text_color(M.inkDim).child("SEARCHING...")));
    }
    // Nothing to show: the panel folds to the search box, whose placeholder says what to do.
    const any = this.results.length > 0 || this.channels.length > 0;
    if (!any && !this.message) return div();
    if (!any) {
      return center(div().text_center().font_family(TEXT).text_size(12).text_color(M.red).child(this.message));
    }
    const rows = [
      ...(this.message ? [div().px(8).py(4).text_size(11).text_color(M.red).child(this.message)] : []),
      ...(this.channels.length ? [this.section("CHANNELS"), ...this.channels.map((c) => this.channelRow(c))] : []),
      ...(this.results.length ? [this.section("VIDEOS"), ...this.results.map((r) => this.row(t, r))] : []),
    ];
    return v_flex().flex_1().min_h(0).pr(2).pb(2).child(scrollArea("yt-results", this.list, rows.length, v_flex().children(rows)));
  }

  render() {
    // Fold the panel (maple-yt-controls sizes it) unless there is something to show.
    const expanded = this.results.length > 0 || this.channels.length > 0 || Boolean(this.channel)
      || this.searching || Boolean(this.message) || Boolean(this.starting);
    if (!this.preview && shared("yt.expanded") !== expanded) setShared("yt.expanded", expanded);
    const t = panelTheme();
    return v_flex().id("yt-search").size_full().min_h(0).text_color(M.ink)
      .child(titleBar("YOUTUBE"))
      .child(v_flex().flex_1().min_h(0).mx(4).mb(4).bg(M.panel).border_1().border_color(M.white).rounded(2)
        .child(h_flex().flex_none().h(30).mx(4).mt(4).mb(2).pl(6).pr(4).gap(6).items_center()
          .bg(M.white).border_1().border_color(this.focused ? M.btnEdge : M.titleLine).rounded(3)
          .on_key_down((e, cx) => { if (e.key === "escape") (this.channel ? this.back(cx) : this.clear(cx)); })
          .child(div().flex_1().min_w(0).child(Input.new(this.input).w_full().h(24).px(2).font_family(TEXT).text_size(12).text_color(M.ink)))
          .when(this.results.length > 0 || this.channels.length > 0 || Boolean(this.channel) || Boolean(this.message), (el) => el.child(
            div().id("yt-clear").flex_none().px(3).cursor_pointer().font_family(PIXEL).text_size(10)
              .text_color(M.inkDim).hover((s) => s.text_color(M.ink))
              .tooltip("Close the results (Esc)")
              .on_click((_e, cx) => this.clear(cx))
              .child("X")))
          // The v83 Item Search window's SEARCH button: normal, mouseOver, pressed.
          .child(div().id("yt-go").flex_none().w(38).h(17).cursor_pointer()
            .on_hover((on, cx) => { this.btn = on ? "mouseOver" : "normal"; cx.notify(); })
            .on_mouse_down("left", (_e, cx) => { this.btn = "pressed"; cx.notify(); })
            .on_mouse_up("left", (_e, cx) => { this.btn = "mouseOver"; cx.notify(); })
            .on_click((_e, cx) => this.submit(cx))
            .child(image(`mods/maple-yt-search/search-${this.btn ?? "normal"}.png`).w(38).h(17))))
        .child(this.body(t)));
  }
}

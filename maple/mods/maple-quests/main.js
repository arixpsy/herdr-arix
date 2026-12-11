// The quest board of the focused terminal's repo, as a Maple window in a column right of the
// panes. The `quests` helper next to this file (linked as herdr-quest) keeps the board: one JSON
// file per repo plus the repo's BACKLOG.md, and each terminal's NOW quest in its maple.quest
// label. This column asks it for the board (`quests list --json`) and shows NOW (the quest, its
// detail and its items: review, subtasks, notes), BACKLOG and DONE. Quests are read-only here:
// their source (BACKLOG.md, Jira) decides when one is done. Items are not: clicking a box ticks
// one, clicking its text opens its detail. maple-status's QUESTS button shows and hides the
// column (shared "maple.quests"); » here hides it too. Focus another terminal and it follows.

import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, appHome, checking, focused, setShared, shared, window } from "herdr";
import { M, PIXEL, TEXT, titleBar, button, gauge, scrollState, scrollArea } from "./maple.js";

const KIND_NAMES = { review: "REVIEW", sub: "SUBTASKS", note: "NOTES" };
const SOURCE_COLORS = { jira: "#2f6fd0", file: "#6a8a3a", session: "#8a6aa8" };
const shown = () => shared("maple.quests")?.on !== false;

// Run the helper for terminal `address` (machine/tNN on another machine, where it must be on PATH as herdr-quest).
function quests(address, cwd, args) {
  const [machine, term] = address.includes("/") ? address.split("/") : [null, address];
  const all = [...args, "--terminal", term, ...(cwd ? ["--cwd", cwd] : [])];
  if (machine) return exec("herdr-quest", all, { on: machine });
  const script = `${appHome()}/mods/maple-quests/quests`;
  return exec(window()?.platform === "windows" ? "python" : "python3", [script, ...all]);
}

const countTag = (text) => div().flex_none().h(15).px(4).flex().items_center().rounded(2).bg(M.frameDark)
  .border_1().border_color("#ffffff99").font_family(PIXEL).text_size(8).text_color(M.white).child(text);
const sourceTag = (q) => div().flex_none().h(14).px(3).flex().items_center().rounded(2)
  .bg(SOURCE_COLORS[q.source] ?? M.frameDark).font_family(PIXEL).text_size(7).text_color(M.white)
  .child(q.source === "file" ? "LOCAL" : q.source.toUpperCase());
const idText = (q) => q.source === "session" || q.id.startsWith("md:") ? null : q.id;
const dim = (text) => div().whitespace_normal().font_family(TEXT).text_size(11).text_color(M.inkDim).child(text);

export default class Quests extends View {
  init(_props, cx) {
    this.scroll = scrollState();
    this.board = null;   // the helper's `list --json` for `this.key`
    this.key = null;     // "<terminal>|<cwd>" the board was read for
    this.error = null;
    this.open = new Set(); // expanded rows: "q:<id>" or "i:<quest>#<n>"
    this.showDone = false;
    this.busy = false;
    this.readAt = 0;
    if (checking()) return;
    // Follow focus within half a second; read the board again every 3s for changes made elsewhere.
    cx.timer.every(500, (cx) => {
      const key = this.target();
      if (shown() && key && (key !== this.key || Date.now() - this.readAt > 3000)) this.read(cx);
    });
  }

  target() {
    const f = focused();
    return f?.terminal ? `${f.terminal}|${f.cwd ?? ""}` : null;
  }

  async read(cx) {
    if (this.busy) return;
    const key = this.target();
    if (!key) return;
    this.busy = true;
    const [address, cwd] = key.split("|");
    try {
      const r = await quests(address, cwd, ["list", "--json"]);
      if (r.code === 0) { this.board = JSON.parse(r.stdout); this.error = null; }
      else this.error = r.stderr.trim() || "herdr-quest failed";
    } catch (err) {
      this.error = String(err);
    }
    if (key !== this.key) this.open.clear();
    this.key = key;
    this.readAt = Date.now();
    this.busy = false;
    cx.notify();
  }

  // Tick or untick an item: flip it here at once, then have the helper write it and read the board again.
  async toggle(quest, item, cx) {
    item.done = !item.done;
    cx.notify();
    const [address, cwd] = this.key.split("|");
    await quests(address, cwd, [item.done ? "done" : "undo", String(item.n), "--quest", quest.id]).catch(() => {});
    this.readAt = 0;
  }

  flip(key, cx) {
    this.open.has(key) ? this.open.delete(key) : this.open.add(key);
    cx.notify();
  }

  section(label, count, extra) {
    return h_flex().w_full().gap(6).items_center().pt(8).pb(2).px(2).border_b(1).border_color(M.grid)
      .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(10).text_color(M.frameEdge).child(label))
      .when(count != null, (el) => el.child(countTag(count)))
      .when(Boolean(extra), (el) => el.child(extra));
  }

  item(quest, i) {
    const id = `${quest.id}-${i.n}`;
    const key = `i:${quest.id}#${i.n}`;
    const open = this.open.has(key);
    const note = i.kind === "note";
    return v_flex().w_full().pl(2 + 14 * i.depth).pr(2).py(3).rounded(2).hover((st) => st.bg("#e7e9e0"))
      .child(h_flex().w_full().items_start().gap(5)
        .child(note
          ? div().flex_none().mt(5).ml(4).mr(4).size(5).rounded(1).bg(M.frameEdge)
          : div().id(`box-${id}`).flex_none().mt(1).size(13).border_1().cursor_pointer()
            .bg(i.done ? "#3d9a4a" : M.white).border_color(i.done ? "#3d9a4a" : M.frameDark)
            .flex().items_center().justify_center().font_family(PIXEL).font_bold().text_size(9).text_color(M.white)
            .hover((st) => st.opacity(0.75)).tooltip(i.done ? "Mark as not done" : "Mark as done")
            .on_click((_e, cx) => this.toggle(quest, i, cx))
            .child(i.done ? "✓" : ""))
        .child(div().flex_none().mt(1).font_family(PIXEL).text_size(8).text_color(M.inkDim).child(`${i.n}.`))
        .child(div().id(`txt-${id}`).flex_1().min_w(0).whitespace_normal().font_family(TEXT).text_size(12)
          .text_color(i.done ? M.inkDim : M.ink).when(i.done, (el) => el.line_through())
          .when(Boolean(i.detail), (el) => el.cursor_pointer().on_click((_e, cx) => this.flip(key, cx)))
          .child(i.text))
        .when(Boolean(i.detail), (el) => el.child(div().flex_none().mt(1).font_family(PIXEL).text_size(8)
          .text_color(M.inkDim).child(open ? "▾" : "▸"))))
      .when(open, (el) => el.child(div().pl(note ? 18 : 30).pt(2).child(dim(i.detail))));
  }

  // The NOW quest's items under one header per kind, with a small label where the area changes.
  items(quest) {
    const rows = [];
    for (const kind of Object.keys(KIND_NAMES)) {
      const mine = quest.items.filter((i) => i.kind === kind);
      if (!mine.length) continue;
      const left = mine.filter((i) => !i.done).length;
      rows.push(this.section(KIND_NAMES[kind], kind === "note" ? `${mine.length}` : `${mine.length - left}/${mine.length}`));
      let area = "";
      for (const i of mine) {
        if (i.depth === 0 && (i.area || "") !== area) {
          area = i.area || "";
          if (area) rows.push(div().pt(4).px(2).font_family(PIXEL).text_size(8).text_color(M.frameEdge).child(area.toUpperCase()));
        }
        rows.push(this.item(quest, i));
      }
    }
    return rows;
  }

  now(q) {
    const id = idText(q);
    const done = q.total - q.left;
    return v_flex().w_full().gap(3).px(2).pt(4).pb(2)
      .child(h_flex().gap(4).items_center()
        .child(div().flex_none().font_family(PIXEL).text_size(9).text_color("#cc5588").child("NOW"))
        .when(Boolean(id), (el) => el.child(div().flex_none().font_family(PIXEL).text_size(8).text_color(M.frameEdge).child(id)))
        .child(div().flex_1())
        .when(q.status === "done", (el) => el.child(div().flex_none().h(14).px(3).flex().items_center().rounded(2).bg("#3d9a4a")
          .font_family(PIXEL).text_size(7).text_color(M.white).child("FINISHED")))
        .child(sourceTag(q)))
      .child(div().id("now-title").whitespace_normal().font_family(TEXT).font_bold().text_size(12).text_color(M.ink)
        .when(Boolean(q.url), (el) => el.tooltip(q.url))
        .child(q.title))
      .when(Boolean(q.detail), (el) => el.child(dim(q.detail)))
      .when(q.total > 0, (el) => el.child(h_flex().gap(6).items_center().pt(2)
        .child(div().flex_1().child(gauge(q.left ? "exp" : "mp", done / q.total, 10)))
        .child(div().flex_none().font_family(PIXEL).text_size(8).text_color(M.inkDim).child(q.left ? `${q.left} LEFT` : "ALL CLEAR"))));
  }

  // A backlog or done quest: one line, its detail under it when clicked.
  quest(q, done) {
    const key = `q:${q.id}`;
    const open = this.open.has(key);
    const id = idText(q);
    return v_flex().id(`quest-${q.id}`).w_full().px(2).py(3).rounded(2).cursor_pointer().hover((st) => st.bg("#e7e9e0"))
      .when(Boolean(q.url), (el) => el.tooltip(q.url))
      .on_click((_e, cx) => this.flip(key, cx))
      .child(h_flex().w_full().items_start().gap(5)
        .child(div().flex_none().mt(4).size(7).rounded(4).border_1().border_color(M.frameEdge).when(done, (el) => el.bg(M.frameEdge)))
        .child(div().flex_1().min_w(0).whitespace_normal().font_family(TEXT).text_size(12)
          .text_color(done ? M.inkDim : M.ink).when(done, (el) => el.line_through())
          .child(id ? `${id} ${q.title}` : q.title))
        .child(sourceTag(q)))
      .when(open && Boolean(q.detail), (el) => el.child(div().pl(12).pt(2).child(dim(q.detail))));
  }

  empty(text, hint) {
    return v_flex().w_full().items_center().gap(6).px(14).py(16)
      .child(image("mods/maple-agents/sprites/kino/idle-still.png").size(48).opacity(0.85))
      .child(div().font_family(PIXEL).text_size(10).text_color(M.frameEdge).child(text))
      .child(div().font_family(TEXT).text_size(11).text_color(M.inkDim).text_center().child(hint));
  }

  render() {
    const b = this.key === this.target() ? this.board : null;
    const q = b?.now;
    const rows = [];
    if (!this.target()) rows.push(this.empty("NO TERMINAL", "Focus a terminal to see its repo's quests."));
    else if (!b) rows.push(this.empty(this.error ? "CAN'T READ BOARD" : "LOADING", this.error ?? ""));
    else {
      if (q) rows.push(this.now(q), ...this.items(q));
      else rows.push(this.empty("NO QUEST", "Ask this session to start one (herdr-quest new or start), or add lines to BACKLOG.md."));
      if (b.backlog.length) rows.push(this.section("BACKLOG", `${b.backlog.length}`), ...b.backlog.map((x) => this.quest(x, false)));
      if (b.done.length) {
        rows.push(this.section("DONE", `${b.done.length}`,
          button("qs-done", this.showDone ? "▾" : "▸", { w: 18, h: 15 }).tooltip(this.showDone ? "Hide finished quests" : "Show finished quests")
            .on_click((_e, cx) => { this.showDone = !this.showDone; cx.notify(); })));
        if (this.showDone) rows.push(...b.done.map((x) => this.quest(x, true)));
      }
    }
    return v_flex().size_full().min_h(0).text_color(M.ink)
      .child(titleBar("QUESTS",
        ...(q?.total ? [countTag(`${q.total - q.left}/${q.total}`)] : []),
        button("qs-hide", "»", { w: 22, h: 16 }).tooltip("Hide the quest board (QUESTS in the status bar shows it again)")
          .on_click(() => setShared("maple.quests", { on: false }))))
      .child(v_flex().flex_1().min_h(0).mx(4).mb(4).bg(M.panel).border_1().border_color(M.white).rounded(2).pl(4).pr(2).py(2)
        .child(scrollArea("qs-list", this.scroll, rows.length, v_flex().pb(2).children(rows))));
  }
}

// The review checklist of the focused Claude session, as a Maple window in a column right of
// the panes. A session writes its list with the `review` helper next to this file (linked as
// herdr-review), which keeps it in the terminal's maple.review label as JSON:
// {title, items: [{n, area, text, done}]}. Items show grouped by area; done ones are struck
// through and stay. Clicking an item's box ticks it (or unticks it), and ASK asks the
// session to explain the item ("Explain review item <n>") without changing anything. maple-status's REVIEW button shows and hides the
// column (shared "maple.review"), and counts the items left; » here hides it too. Focus
// another session and the column follows.

import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, focused, terminals, setShared } from "herdr";
import { M, PIXEL, TEXT, titleBar, button, gauge, scrollState, scrollArea } from "./maple.js";

const KEY = "maple.review";

// The focused session's list: { address, title, items }, or null with no Herdr terminal focused.
function current() {
  const address = focused()?.terminal;
  const t = address && terminals().find((x) => x.address === address);
  if (!t) return null;
  let data = {};
  try { data = JSON.parse(t.labels?.[KEY] || "{}"); } catch { /* a broken label reads as empty */ }
  const items = Array.isArray(data.items) ? data.items.filter((i) => Number.isInteger(i?.n) && typeof i.text === "string") : [];
  return { address, title: typeof data.title === "string" ? data.title : "", items };
}

// Items in order, cut into runs of one area each: [{ area, items }].
function byArea(items) {
  const groups = [];
  for (const i of items) {
    const area = i.area || "";
    if (groups.at(-1)?.area !== area) groups.push({ area, items: [] });
    groups.at(-1).items.push(i);
  }
  return groups;
}

// The buttons on an open item, top to bottom, and what each types into the session.
const ACTIONS = {
  ask: {
    tip: (i) => `Ask the session to explain item ${i.n} first`,
    prompt: (i, where) => `Explain review item ${i.n}${where}: ${i.text}. Give me more context: what's wrong and why it matters, where it is (files and lines), and how you'd fix it. Don't change anything yet.`,
  },
};

const countTag = (text) => div().flex_none().h(15).px(4).flex().items_center().rounded(2).bg(M.frameDark)
  .border_1().border_color("#ffffff99").font_family(PIXEL).text_size(8).text_color(M.white).child(text);

export default class Review extends View {
  init() {
    this.scroll = scrollState();
    this.sent = {}; // "<kind>:<address>#<n>" -> when a button sent its prompt, for the SENT flash
  }

  // Tick or untick item n, writing the whole list back to the session's label.
  toggle(list, n) {
    const items = list.items.map((i) => i.n === n ? { ...i, done: !i.done } : i);
    exec("hc", ["label", list.address, `${KEY}=${JSON.stringify({ title: list.title, items })}`]);
  }

  // A button's action: type its prompt into the session (hc send: the text, then Enter).
  send(kind, list, item, cx) {
    const where = item.area ? ` (${item.area})` : "";
    exec("hc", ["send", list.address, ACTIONS[kind].prompt(item, where)]);
    const key = `${kind}:${list.address}#${item.n}`;
    this.sent[key] = Date.now();
    cx.timer.after(2100, (cx) => { delete this.sent[key]; cx.notify(); });
    cx.notify();
  }

  row(list, item) {
    const id = `${list.address}-${item.n}`;
    return h_flex().id(`row-${id}`).w_full().items_start().gap(5).py(3).px(2).rounded(2)
      .hover((st) => st.bg("#e7e9e0"))
      .child(div().id(`box-${id}`).flex_none().mt(1).size(13).border_1().cursor_pointer()
        .bg(item.done ? "#3d9a4a" : M.white).border_color(item.done ? "#3d9a4a" : M.frameDark)
        .flex().items_center().justify_center().font_family(PIXEL).font_bold().text_size(9).text_color(M.white)
        .hover((st) => st.opacity(0.75)).tooltip(item.done ? "Mark as not done" : "Mark as done")
        .on_click(() => this.toggle(list, item.n))
        .child(item.done ? "✓" : ""))
      .child(div().flex_none().mt(1).font_family(PIXEL).text_size(8).text_color(M.inkDim).child(`${item.n}.`))
      .child(div().flex_1().min_w(0).whitespace_normal().font_family(TEXT).text_size(12)
        .text_color(item.done ? M.inkDim : M.ink).when(item.done, (el) => el.line_through()).child(item.text))
      .when(!item.done, (el) => el.child(v_flex().flex_none().gap(3).children(Object.keys(ACTIONS).map((kind) => {
        const sent = Boolean(this.sent[`${kind}:${list.address}#${item.n}`]);
        return button(`${kind}-${id}`, sent ? "SENT" : kind.toUpperCase(), { w: 34, h: 16, enabled: !sent })
          .tooltip(ACTIONS[kind].tip(item))
          .when(!sent, (b) => b.on_click((_e, cx) => this.send(kind, list, item, cx)));
      }))));
  }

  areaHeader(group) {
    const left = group.items.filter((i) => !i.done).length;
    return h_flex().w_full().gap(6).items_center().pt(6).pb(2).px(2).border_b(1).border_color(M.grid)
      .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(10).text_color(left ? M.frameEdge : M.inkDim)
        .child((group.area || "General").toUpperCase()))
      .child(countTag(`${group.items.length - left}/${group.items.length}`));
  }

  empty() {
    return v_flex().size_full().items_center().justify_center().gap(6).px(14)
      .child(image("mods/maple-agents/sprites/kino/idle-still.png").size(48).opacity(0.85))
      .child(div().font_family(PIXEL).text_size(10).text_color(M.frameEdge).child("NO REVIEW LIST"))
      .child(div().font_family(TEXT).text_size(11).text_color(M.inkDim).text_center()
        .child("Ask this session to put its review in herdr-review. Items get struck off here as they're fixed."));
  }

  render() {
    const list = current();
    const items = list?.items ?? [];
    const done = items.filter((i) => i.done).length;
    const rows = byArea(items).flatMap((g) => [this.areaHeader(g), ...g.items.map((i) => this.row(list, i))]);
    return v_flex().size_full().min_h(0).text_color(M.ink)
      .child(titleBar("REVIEW",
        ...(items.length ? [countTag(`${done}/${items.length}`)] : []),
        button("rv-hide", "»", { w: 22, h: 16 }).tooltip("Hide the review list (REVIEW in the status bar shows it again)").on_click(() => setShared("maple.review", { on: false }))))
      .child(v_flex().flex_1().min_h(0).mx(4).mb(4).bg(M.panel).border_1().border_color(M.white).rounded(2).pl(4).pr(2).py(2)
        .child(!items.length ? this.empty() : v_flex().size_full().min_h(0)
          .child(v_flex().flex_none().gap(3).px(2).pt(2).pb(4)
            .when(Boolean(list.title), (el) => el.child(div().whitespace_normal().font_family(TEXT).font_bold().text_size(12).text_color(M.ink).child(list.title)))
            .child(h_flex().gap(6).items_center()
              .child(div().flex_1().child(gauge(done === items.length ? "mp" : "exp", done / items.length, 10)))
              .child(div().flex_none().font_family(PIXEL).text_size(8).text_color(M.inkDim).child(done === items.length ? "ALL CLEAR" : `${items.length - done} LEFT`))))
          .child(scrollArea("rv-list", this.scroll, rows.length, v_flex().pb(2).children(rows)))));
  }
}

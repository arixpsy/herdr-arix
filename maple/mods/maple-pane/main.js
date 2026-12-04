// A pane's header in the maple look: the sidebar panels' periwinkle band with the name in a
// white title box. For layouts that frame their panes:
//   { "tab": "active", "pane": { "header": { "content": { "mod": "maple-pane" } } } }
// Shows the program's icon (the app's program table), the agent's name or
// the terminal's title, the folder, and the agent's status; buttons split, zoom and close
// this pane. Props from the app: { pane, terminal }. Click: focus the pane.

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, layout } from "herdr";
import { M, PIXEL, TEXT, gradient, panelTheme } from "./maple.js";

// Match the first visible tab frame, including the active child of a stack.
function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter(child => !child.hidden);
    children = [visible.find(child => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) {
    const frame = paneFrame(child);
    if (frame) return frame;
  }
  return null;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class Pane extends View {
  init() { this.hovered = false; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .relative()
      .p(3)
      .rounded(3)
      .text_color("#ffffff")
      .hover((s) => s.bg("#ffffff40"))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/maple-pane/${icon}.svg`).size(14));
  }

  render(cx) {
    const t = panelTheme();
    const p = this.me();
    if (!p) return div();
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 14, t.dim);
    const st = p.status;
    const pane = p.pane;
    const bottom = paneFrame(layout())?.header?.position === "bottom";
    return h_flex()
      .id(`pane-head-${pane}`)
      .relative()
      .size_full()
      .px(5)
      .gap(6)
      .items_center()
      .when(bottom, el => el.border_t(1))
      .when(!bottom, el => el.border_b(1))
      .border_color("#557799")
      // The focused pane's band is the selection blue; the others keep the periwinkle.
      .child(p.focused ? gradient("#4f8fe0", "#2a62c9") : gradient(M.frame, M.frameDark))
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      // The white title box: icon, name, folder.
      .child(h_flex().relative().flex_1().min_w(0).h(21).px(7).gap(7).items_center()
        .bg("#ffffff").border_1().border_color(p.focused ? "#1d4f9c" : M.titleLine).rounded(3).overflow_hidden()
        // The focused pane's title box gets the selected tiles' pink edge.
        .when(Boolean(p.focused), (el) => el.child(div().absolute().left(0).top(0).bottom(0).w(3).bg(M.pink)))
        .when(Boolean(pic), (el) => el.child(pic))
        .child(div().flex_none().truncate().max_w(260).font_family(TEXT).font_bold().text_size(12).text_color("#222222").child(name))
        .child(div().flex_1().truncate().font_family(TEXT).text_size(11).text_color("#7d7a6c").child(folder(p.cwd)))
        .when(st === "working", el => el.child(div().relative().w(26).h(8).flex_none().bg(M.gaugeBack).border_1().border_color("#000000").overflow_hidden()
          // A still half-full gauge: a looping one redraws the whole window at 30 fps (about 37% CPU here).
          .child(div().absolute().left(0).top(0).bottom(0).w(12).overflow_hidden().child(gradient(M.exp[0], M.exp[1], 90)))))
        .when(st === "blocked", el => el.child(div().relative().flex_none().h(15).px(6).flex().items_center().rounded(3).border_1().border_color("#00000066").overflow_hidden()
          .child(gradient(M.hp[0], M.hp[1])).child(div().relative().font_family(PIXEL).text_size(8).text_color("#ffffff").child("NEEDS YOU"))))
        .when(st === "done", el => el.child(div().relative().size(10).flex_none().rounded(2).border_1().border_color(M.btnEdge).overflow_hidden().child(gradient(M.mp[0], M.mp[1])))))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })));
  }
}

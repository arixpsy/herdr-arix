// Notifications as the v83 NPC chat window (UIWindow.img/UtilDlgEx): a light gray
// frame, a portrait slot with the agent's pet, the dark navy name bar, a white text
// box, and the window's own OK and END CHAT buttons. OK (or a click anywhere) runs
// the notification's action, such as going to the agent; END CHAT only dismisses it.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, terminals, appHome } from "herdr";
import * as fs from "fs/promises";
import { TEXT, PIXEL } from "./maple.js";

const PETS = "mods/maple-agents/sprites";
// The level says what happened; the pet acts it out with the matching agent animation.
const px2 = (n) => `${n}px`;
const ANIM = { success: "done", error: "blocked", warning: "blocked", info: "idle" };

// The same pick as maple-agents: a hash of the agent's top-level parent.
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

export default class MapleToast extends View {
  init(_props, cx) {
    this.pets = [];
    this.hover = null;
    cx.spawn(async (cx) => {
      try {
        this.pets = (await fs.readdir(`${appHome()}/${PETS}`)).filter((n) => !n.startsWith(".")).sort();
        cx.notify();
      } catch { /* no pets: the leaf stands in */ }
    });
  }

  // The portrait and the name under it: the agent's pet, or the maple leaf and "Herdr".
  portrait(p) {
    const address = p.action?.args?.terminal;
    if (!this.pets.length || typeof address !== "string") {
      return { pic: image("mods/maple-chrome/maple-leaf.png").size(26), name: "Herdr" };
    }
    const parents = new Map(terminals().filter((k) => k.parent).map((k) => [k.address, k.parent]));
    let root = address;
    for (let i = 0; i < 16 && parents.get(root); i++) root = parents.get(root);
    const pet = this.pets[hash(root) % this.pets.length];
    const name = pet.replace(/-/g, " ");
    return { pic: image(`${PETS}/${pet}/${ANIM[p.level] ?? "idle"}.webp`).w(42).h(38), name };
  }

  sprite(id, file, onClick) {
    const on = this.hover === id;
    return div().id(id).flex_none().cursor_pointer()
      .on_hover((h, cx) => { this.hover = h ? id : this.hover === id ? null : this.hover; cx.notify(); })
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(); })
      .child(image(`mods/maple-toast/${file}${on ? "-hover" : ""}.png`).w(file === "ok" ? 46 : 85).h(18));
  }

  render() {
    const p = props() ?? {};
    const go = () => {
      if (p.action?.name) run(p.action.name, p.action.args ?? {});
      closeOverlay(p.overlay);
    };
    const body = typeof p.body === "string" ? p.body : "";
    const face = this.portrait(p);
    return h_flex()
      .id("toast")
      .when(Boolean(p.fitHeight), (el) => el.w_full().min_h(76).flex_none())
      .when(!p.fitHeight, (el) => el.size_full())
      .p(5)
      .gap(6)
      .items_stretch()
      .bg("#e4e4e0")
      .border_1()
      .border_color("#ffffff")
      .cursor_pointer()
      .on_click(go)
      // The portrait slot with the navy name bar under it, as in the NPC chat window.
      .child(v_flex().flex_none().w(62).gap(2)
        .child(div().flex_1().min_h(0).bg("#d6d6d0").border_1().border_color("#555555").rounded(3)
          .flex().items_end().justify_center().pb(1)
          .child(face.pic))
        .child(h_flex().flex_none().h(13).justify_center().items_center().rounded(2).bg("#113355").border_1().border_color("#000000")
          .child(div().truncate().font_family(PIXEL).text_size(7).text_color("#ffffff").child(face.name.toUpperCase()))))
      .child(v_flex().flex_1().min_w(0).gap(3)
        // The white text box: the title in bold, then the message, two lines in all.
        .child(div().flex_1().min_h(0).px(7).bg("#ffffff").border_1().border_color("#9a9a94").rounded(2)
          .flex().items_center()
          .child(v_flex().w_full().h(29).overflow_hidden().font_family(TEXT).text_size(11.5).line_height(px2(14.5)).text_color("#33332b")
            .child(div().truncate().font_weight(700).text_color("#113355").child(p.title ?? "Herdr"))
            .child(div().truncate().child(body || " "))))
        // The window's buttons along the bottom, right-aligned as in the NPC chat window.
        .child(h_flex().flex_none().gap(4).justify_end()
          .when(Boolean(p.action?.name), (el) => el.child(this.sprite("toast-ok", "ok", go)))
          .child(this.sprite("toast-end", "end-chat", () => closeOverlay(p.overlay)))));
  }
}

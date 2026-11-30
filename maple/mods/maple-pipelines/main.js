// The GitLab pipelines the focused Claude session tracks, as a row of v83 EXP-bar segments:
// the repo name, then a gauge that fills with finished jobs over all jobs, colored by status.
// A session tracks pipelines by labelling its own terminal maple.pipelines (the `track`
// helper next to this file does it): entries "<project>[:<pipeline>|@<ref>]" joined by
// commas, where <project> is an ID or a path. Focus another session and the strip follows.
// maple-status shows or hides the strip with its CI/CD ON/OFF button. Data comes from `glab api` (glab keeps its own login),
// every 20s down to 3s as a running pipeline nears its end (60s when nothing runs), and not
// while the window is hidden.
// Click a segment to expand it into stages and job tiles, with PLAY for manual jobs and
// RETRY for failed ones (each asks SURE? first).

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, window, checking, focused, terminals, run, settings } from "herdr";
import { M, PIXEL, TEXT, gradient, button } from "./maple.js";
const HINT = "No pipeline tracked in this session. Ask it to track one (herdr-track), or run herdr-track in its folder.";
// About one character of Galmuri11 Spaced at 11px, and how long each one-character step shows.
const NOTICE_CHAR_PX = 7;
const NOTICE_STEP_MS = 90;

const KEY = "maple.pipelines";
// The strip's height folded and with a pipeline expanded, and a stage column's width.
const COLLAPSED = 30;
const EXPANDED = 230;
const STAGE_W = 220;
// A grouped tile shows its most pressing job's status.
const ORDER = ["failed", "running", "pending", "created", "preparing", "waiting_for_resource", "scheduled", "manual", "canceled", "skipped", "success"];
const worst = (statuses) => ORDER.find((st) => statuses.includes(st)) ?? statuses[0];

// A small round status mark, in GitLab's meanings and the status bar's colors.
function statusIcon(status) {
  const ring = (bg, mark, color = "#ffffff") => div().flex_none().size(14).rounded_full().bg(bg).flex().items_center().justify_center()
    .font_family(PIXEL).text_size(7).text_color(color).child(mark);
  if (status === "running") return svg("mods/workspace-chrome/spinner.svg").size(13).flex_none().text_color("#2a62c9").spin(900);
  if (status === "success") return ring("#3d9a4a", "✓");
  if (status === "failed") return ring("#dd1111", "×");
  if (status === "manual") return ring("#e07a00", "▶");
  if (status === "canceled" || status === "skipped") return ring("#9aa3ad", "–");
  return ring("#d6dbe6", "•", "#6d7680");
}
// Poll rate: sooner as a running pipeline nears its end, so the finish shows quickly
// without polling hard through the long middle. Waiting with no jobs counted: WAITING.
// Nothing running: IDLE.
const IDLE = 60000;
const WAITING = 15000;
const BY_PROGRESS = [[0.95, 3000], [0.8, 5000], [0.5, 10000], [0, 20000]];

function nextDelay(states) {
  const live = states.filter((s) => LIVE.has(s?.pipeline?.status));
  if (!live.length) return IDLE;
  const counted = live.filter((s) => s.total > 0);
  if (!counted.length) return WAITING;
  const furthest = Math.max(...counted.map((s) => s.done / s.total));
  return BY_PROGRESS.find(([from]) => furthest >= from)[1];
}
const LIVE = new Set(["running", "pending", "created", "preparing", "waiting_for_resource", "scheduled"]);
const FINISHED = new Set(["success", "failed", "canceled", "skipped", "manual"]);
// Gauge fill per pipeline status: the status bar's EXP, MP and HP colors, and two quieter ones.
const FILL = {
  running: M.exp, success: M.mp, failed: M.hp,
  manual: ["#ffb347", "#e07a00"], canceled: ["#9aa3ad", "#6d7680"], skipped: ["#9aa3ad", "#6d7680"],
};
const WORD = {
  running: "RUN", pending: "WAIT", created: "WAIT", preparing: "WAIT", waiting_for_resource: "WAIT",
  scheduled: "SCHED", success: "PASS", failed: "FAIL", canceled: "STOP", skipped: "SKIP", manual: "MANUAL",
};

async function api(path) {
  const r = await exec("glab", ["api", path], { timeout: 20000 });
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || "glab failed").trim().split("\n").pop());
  return JSON.parse(r.stdout || "null");
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

// The focused session's entries, parsed: { key, project, pipeline?, ref? }.
function tracked() {
  const address = focused()?.terminal;
  const t = address && terminals().find((x) => x.address === address);
  return (t?.labels?.[KEY] ?? "").split(",").map((e) => e.trim()).filter(Boolean).map((key) => {
    const m = /^([^:@]+)(?::(\d+)|@(.+))?$/.exec(key);
    return m ? { key, project: m[1], pipeline: m[2], ref: m[3] } : null;
  }).filter(Boolean);
}

export default class Pipelines extends View {
  init(_props, cx) {
    this.state = {}; // entry key -> { pipeline, name, done, total, error }
    this.names = {}; // project -> its short name
    this.hover = null;
    this.shownKeys = "";
    this.expanded = null; // the entry key whose stages are showing
    this.confirm = null;  // { id, until }: a PLAY/RETRY waiting for its second click
    this.busy = {};       // job id -> true while its action runs
    if (checking()) return;
    this.poll(cx);
  }

  // One round of fetches for the focused session's entries, then the next round after nextDelay().
  poll(cx) {
    cx.spawn(async (cx) => {
      if (window()?.visible !== false) {
        await Promise.all(tracked().map((e) => this.fetch(e)));
        cx.notify();
      }
      cx.timer.after(nextDelay(tracked().map((e) => this.state[e.key])), (cx) => this.poll(cx));
    });
  }

  async fetch(e) {
    const p = encodeURIComponent(e.project);
    try {
      if (!this.names[e.project]) {
        const proj = await api(`projects/${p}`);
        this.names[e.project] = proj?.path ?? e.project;
      }
      const pipeline = e.pipeline
        ? await api(`projects/${p}/pipelines/${e.pipeline}`)
        : ((await api(`projects/${p}/pipelines?per_page=1${e.ref ? `&ref=${encodeURIComponent(e.ref)}` : ""}`)) ?? [])[0] ?? null;
      let done = 0, total = 0, jobs = null;
      // Jobs are read while the pipeline runs (for the gauge) or while it is expanded (for the tiles).
      if (pipeline && (LIVE.has(pipeline.status) || this.expanded === e.key)) {
        // GitLab pages jobs 100 at a time; big pipelines have more.
        jobs = [];
        for (let page = 1; page <= 10; page++) {
          const batch = (await api(`projects/${p}/pipelines/${pipeline.id}/jobs?per_page=100&page=${page}&include_retried=false`)) ?? [];
          jobs.push(...batch);
          if (batch.length < 100) break;
        }
        total = jobs.length;
        done = jobs.filter((j) => FINISHED.has(j.status)).length;
      }
      if (!LIVE.has(pipeline?.status)) { done = 0; total = 0; }
      this.state[e.key] = { pipeline, done, total, jobs: jobs ?? (this.state[e.key]?.pipeline?.id === pipeline?.id ? this.state[e.key]?.jobs : null) };
    } catch (err) {
      this.state[e.key] = { ...this.state[e.key], error: String(err?.message ?? err).slice(0, 100) };
    }
  }

  // Fetch entries the focused session just started tracking, at once. (maple-status shows
  // and hides this strip: a hidden block isn't drawn, so it couldn't bring itself back.)
  sync(entries, cx) {
    const keys = entries.map((e) => e.key).join(",");
    if (keys === this.shownKeys) return;
    this.shownKeys = keys;
    const fresh = entries.filter((e) => !this.state[e.key]);
    if (fresh.length) cx.spawn(async (cx) => { await Promise.all(fresh.map((e) => this.fetch(e))); cx.notify(); });
  }

  segment(e) {
    const s = this.state[e.key] ?? {};
    const name = this.names[e.project] ?? e.project.split("/").pop();
    const pl = s.pipeline;
    const status = pl?.status;
    const live = LIVE.has(status);
    const at = !pl ? 0 : live ? (s.total ? s.done / s.total : 0.04) : 1;
    const fill = FILL[status] ?? ["#7a8696", "#556070"];
    const ref = pl ? pl.ref.replace(/^refs\/merge-requests\/(\d+)\/head$/, "!$1") : "";
    const label = s.error && !pl ? "NO DATA"
      : s.pipeline === null ? "NO PIPELINE" : !pl ? "LOADING"
      : `${WORD[status] ?? status.toUpperCase()} ${ref}${live && s.total ? ` ${s.done}/${s.total}` : ` ${ago(pl.updated_at ?? pl.created_at)}`}`;
    const id = `pl-${e.key}`;
    return h_flex().id(id).flex_1().min_w(0).h_full().gap(5).px(5).items_center().cursor_pointer()
      .when(this.hover === id || this.expanded === e.key, (el) => el.bg("#ffffff14"))
      .on_hover((on, cx) => { this.hover = on ? id : this.hover === id ? null : this.hover; cx.notify(); })
      .tooltip(pl ? `${name} · pipeline #${pl.iid ?? pl.id} · ${status} · ${pl.ref} · ${ago(pl.updated_at ?? pl.created_at)} ago\nClick to show its stages and jobs` : s.error ?? (s.pipeline === null ? `${name}: no pipeline found` : `${name}: loading`))
      .on_click((_ev, cx) => this.toggle(e, cx))
      .child(div().flex_none().max_w(84).truncate().font_family(PIXEL).font_bold().text_size(8).text_color("#ffffff").child(name.toUpperCase()))
      .child(div().relative().flex_1().min_w(40).h(14).bg(M.gaugeBack).border_1().border_color("#000000").overflow_hidden()
        .child(div().absolute().left(0).top(0).bottom(0).w(`${Math.max(0, Math.min(1, at)) * 100}%`).overflow_hidden()
          .child(gradient(fill[0], fill[1], 90))
          .child(div().absolute().top(0).left(0).right(0).h("40%").bg("#ffffff40"))
          // A running gauge pulses, like EXP coming in.
          .when(status === "running", (el) => el.loop("opacity", { from: 0.65, to: 1, period: 900 })))
        .children([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => div().absolute().top(0).bottom(0).left(`${i * 10}%`).w(1).bg("#ffffff1c")))
        .child(div().absolute().left(0).right(0).top(0).bottom(0).flex().items_center().justify_center()
          .child(div().truncate().font_family(PIXEL).text_size(8).text_color(s.error && !pl ? "#ffb0b0" : "#ffffff").child(label))));
  }

  // Expand a segment into its stages, or fold it back; the strip grows to EXPANDED px.
  toggle(e, cx) {
    this.expanded = this.expanded === e.key ? null : e.key;
    this.confirm = null;
    run("layout.resize", { id: "pipelines", px: this.expanded ? EXPANDED : COLLAPSED });
    if (this.expanded) cx.spawn(async (cx) => { await this.fetch(e); cx.notify(); });
    cx.notify();
  }

  // PLAY a manual job or RETRY a failed one: the first click arms it for 3s, the second runs it.
  action(e, job, verb, cx) {
    const id = `${verb}-${job.ids.join("-")}`;
    if (this.confirm?.id !== id || Date.now() > this.confirm.until) {
      this.confirm = { id, until: Date.now() + 3000 };
      cx.timer.after(3100, (cx) => cx.notify());
      cx.notify();
      return;
    }
    this.confirm = null;
    const p = encodeURIComponent(e.project);
    for (const jid of job.ids) this.busy[jid] = true;
    cx.notify();
    cx.spawn(async (cx) => {
      for (const jid of job.ids) {
        try { await exec("glab", ["api", "-X", "POST", `projects/${p}/jobs/${jid}/${verb}`], { timeout: 20000 }); } catch { /* the next poll shows the real state */ }
        delete this.busy[jid];
      }
      await this.fetch(e);
      cx.notify();
    });
  }

  // Jobs grouped by stage (in the order stages started) and by name, so a 16-way matrix job is one tile.
  stages(jobs) {
    const byStage = new Map();
    for (const j of [...jobs].sort((a, b) => a.id - b.id)) {
      if (!byStage.has(j.stage)) byStage.set(j.stage, new Map());
      const base = j.name.replace(/:\s*\[.*\]$/, "").replace(/ \d+\/\d+$/, "");
      const group = byStage.get(j.stage);
      if (!group.has(base)) group.set(base, { name: base, ids: [], statuses: [] });
      const g = group.get(base);
      g.ids.push(j.id);
      g.statuses.push(j.status);
    }
    return [...byStage].map(([stage, group]) => ({ stage, jobs: [...group.values()].map((g) => ({ ...g, status: worst(g.statuses) })) }));
  }

  jobTile(e, job, cx) {
    const manual = job.status === "manual";
    const failed = job.status === "failed";
    const verb = manual ? "play" : failed ? "retry" : null;
    const id = verb && `${verb}-${job.ids.join("-")}`;
    const armed = id && this.confirm?.id === id && Date.now() <= this.confirm.until;
    const working = job.ids.some((jid) => this.busy[jid]);
    return h_flex().flex_none().h(22).px(5).gap(5).items_center().rounded(2).bg("#ffffff").border_1().border_color(M.grid)
      .child(statusIcon(job.status))
      .child(div().flex_1().min_w(0).truncate().font_family(TEXT).text_size(11).text_color("#33332b").child(job.name))
      .when(job.ids.length > 1, (el) => el.child(div().flex_none().px(4).h(14).flex().items_center().rounded(7).bg("#d6dbe6")
        .font_family(PIXEL).text_size(7).text_color("#4a5878").child(String(job.ids.length))))
      .when(Boolean(verb), (el) => el.child(div().id(`act-${id}`).relative().flex_none().h(16).px(5).flex().items_center().rounded(2)
        .border_1().border_color(M.btnEdge).overflow_hidden().cursor_pointer()
        .child(gradient(...(armed ? M.hp : manual ? ["#ffb347", "#e07a00"] : M.btn)))
        .child(div().relative().font_family(PIXEL).text_size(7).text_color("#ffffff")
          .child(working ? "..." : armed ? "SURE?" : manual ? "PLAY" : "RETRY"))
        .on_click((_ev, cx) => { if (!working) this.action(e, job, verb, cx); })));
  }

  detail(e, cx) {
    const s = this.state[e.key] ?? {};
    const pl = s.pipeline;
    const stages = s.jobs ? this.stages(s.jobs) : null;
    return v_flex().relative().flex_1().min_h(0).px(6).pb(6).gap(4)
      .child(h_flex().flex_none().h(18).gap(6).items_center()
        .child(div().font_family(PIXEL).text_size(8).text_color("#c8d0c8")
          .child(pl ? `${(this.names[e.project] ?? e.project).toUpperCase()} · PIPELINE #${pl.iid ?? pl.id} · ${pl.ref}` : "LOADING"))
        .child(div().flex_1())
        .when(Boolean(pl?.web_url), (el) => el.child(button("pl-open", "OPEN IN GITLAB", { h: 16 }).on_click(() => exec("open", [pl.web_url])))))
      .child(!stages ? div().font_family(TEXT).text_size(11).text_color("#c8d0c8").child("Loading jobs…")
        : h_flex().id("pl-stages").flex_1().min_h(0).gap(8).items_stretch().overflow_x_scroll()
          .children(stages.map((st, i) => v_flex().id(`stage-${i}`).flex_none().w(STAGE_W).min_h(0).p(3).gap(3)
            .bg("#aabbd8").border_1().border_color("#ffffff").rounded(5)
            // The maple panels' white title box with the stage name.
            .child(h_flex().flex_none().h(18).px(6).items_center().bg("#ffffff").border_1().border_color(M.titleLine).rounded(3)
              .child(div().truncate().font_family(PIXEL).text_size(8).text_color("#222222").child(st.stage.toUpperCase())))
            .child(v_flex().id(`stage-jobs-${i}`).flex_1().min_h(0).gap(3).overflow_y_scroll()
              .children(st.jobs.map((j) => this.jobTile(e, j, cx)))))));
  }

  // A message crossing the strip from its right edge to off its left, one character a
  // frame, like the game's scrolling notice bar. Native frames: no timer redraws.
  notice(text) {
    const width = this.noticeWidth ?? 0;
    const pad = Math.max(1, Math.ceil(width / NOTICE_CHAR_PX));
    const line = "\u00a0".repeat(pad) + text.replaceAll(" ", "\u00a0");
    const frames = Array.from({ length: pad + text.length }, (_, k) => line.slice(k));
    return div().id("notice").relative().flex_1().min_w(0).h_full().overflow_hidden().flex().items_center()
      .on_size_change((size, cx) => {
        const w = size.width / (settings()?.zoom || 1); // window px, at the app's zoom
        if (Math.abs(w - width) > NOTICE_CHAR_PX) { this.noticeWidth = w; cx.notify(); }
      })
      .child(div().id(`notice-text-${pad}`).whitespace_nowrap().font_family(TEXT).text_size(11).text_color("#c8d0c8")
        .when(width > 0, (el) => el.frames(frames, NOTICE_STEP_MS)));
  }

  render(cx) {
    const entries = tracked();
    this.sync(entries, cx);
    const open = entries.find((e) => e.key === this.expanded);
    if (this.expanded && !open) {
      // The expanded pipeline is no longer tracked (or another session took focus): fold.
      this.expanded = null;
      run("layout.resize", { id: "pipelines", px: COLLAPSED });
    }
    return v_flex().id("pipelines").relative().size_full().min_w(0)
      .border_t(1).border_color("#000000")
      // The status bar's dark green gauge box.
      .child(gradient(M.gaugeTop, M.gaugeBack))
      .child(h_flex().relative().flex_none().h(COLLAPSED - 1).min_w(0).px(4).py(4).gap(2).items_center()
        .child(h_flex().relative().flex_none().h_full().px(6).mr(2).items_center().rounded(3).bg("#111111")
          .child(div().font_family(PIXEL).font_bold().text_size(8).text_color("#ffcc00").child("CI/CD")))
        .children(entries.map((e) => this.segment(e)))
        // Nothing tracked: say how to track, in the gauge's place.
        .when(!entries.length, (el) => el.child(this.notice(HINT))))
      .when(Boolean(open), (el) => el.child(this.detail(open, cx)));
  }
}

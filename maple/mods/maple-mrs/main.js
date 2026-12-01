// The merge requests (GitLab) and pull requests (GitHub) the focused Claude session tracks,
// as a line of quest notice cards: the v83 quest mark, the MR title, its objectives (what
// merging needs: approvals, checks, conflicts, threads), a quest progress gauge, and OPEN and
// MERGE (AUTO-MERGE while checks run; it asks to confirm first).
// A session tracks them by labelling its own terminal maple.mrs (the `track-mr` helper next
// to this file does it): entries "gl:<project>!<iid>" or "gh:<owner>/<repo>#<n>", joined
// by commas. Focus another session and the strip follows. maple-status shows or hides the
// strip with its MR ON/OFF button. Data comes from `glab api` and `gh` (each keeps its own
// login), every 15s while checks run or GitLab is still checking, 30s while open, 5 minutes
// once everything is merged or closed, and not while the window is hidden.
// With nothing tracked the strip folds to a 30px scrolling hint.

import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, window, checking, focused, terminals, run, layout } from "herdr";
import { M, PIXEL, TEXT, gradient, button, statusIcon, notice, stripBackdrop } from "./maple.js";

const KEY = "maple.mrs";
const HINT = "No merge request tracked in this session. Ask it to track one (herdr-track-mr), or run herdr-track-mr on its branch.";
// The strip's height with nothing tracked, and a quest card's size; the strip is a card tall.
const COLLAPSED = 30;
const CARD_W = 250;
const CARD_H = 204;
// v83 quest marks (UI.wz UIWindow.img/QuestIcon): the lightbulb of a quest ready to turn in,
// the open book of one in progress, the closed quest book of a finished one.
const QUEST_ICON = { ready: "mods/maple-mrs/icons/ready.webp", progress: "mods/maple-mrs/icons/progress.webp", done: "mods/maple-mrs/icons/done.webp" };
const GREEN = ["#7ed957", "#2e8b2e"];
// After MERGE: how often to look until the host reports it merged, and how long to wait.
const MERGE_POLL = 3000;
const MERGE_WAIT = 120000;
const MERGED = ["#c9a0ff", "#7a3fd6"];
const QUIET = ["#9aa3ad", "#6d7680"];

async function json(cmd, args) {
  const r = await exec(cmd, args, { timeout: 20000 });
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || `${cmd} failed`).trim().split("\n").pop());
  return JSON.parse(r.stdout || "null");
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

// A timestamp (ms) as the local time of day, "15:31". (A relative age would freeze at
// whatever it was when the card last drew.)
function clock(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// The focused session's entries, parsed: { key, provider, repo, num }.
function tracked() {
  const address = focused()?.terminal;
  const t = address && terminals().find((x) => x.address === address);
  return (t?.labels?.[KEY] ?? "").split(",").map((e) => e.trim()).filter(Boolean).map((key) => {
    const m = /^(gl|gh):(.+)[!#](\d+)$/.exec(key);
    return m ? { key, provider: m[1], repo: m[2], num: m[3], terminal: address } : null;
  }).filter(Boolean);
}

// ---- one MR/PR, read into the same shape from either host:
// { title, url, state: open|merged|closed, draft, source, target, updated,
//   ci: running|success|failed|null, checks: [{name, status}], pipeline,
//   approvals: { given, needed, approved, by: [names], rules: [{name, given, needed}] },
//   ready, canAuto, auto, blockers: [words], method }

// GitLab's detailed_merge_status, in words; "mergeable" means nothing blocks.
const GITLAB_BLOCKER = {
  not_approved: "Needs approval", ci_must_pass: "Pipeline must pass", ci_still_running: "Pipeline running",
  conflict: "Has conflicts", discussions_not_resolved: "Unresolved threads", draft_status: "Draft",
  need_rebase: "Needs rebase", blocked_status: "Blocked by another MR", requested_changes: "Changes requested",
  checking: "GitLab is checking", unchecked: "GitLab is checking", approvals_syncing: "GitLab is checking",
  preparing: "GitLab is checking", external_status_checks: "External checks pending",
  jira_association_missing: "Needs a Jira key", security_policy_violations: "Security policy",
  merge_request_blocked: "Blocked", not_open: "Not open",
};
const PIPELINE_CI = { success: "success", failed: "failed", canceled: "failed", running: "running", pending: "running", created: "running", preparing: "running", waiting_for_resource: "running", scheduled: "running", manual: "manual", skipped: "success" };

async function readGitLab(e) {
  const base = `projects/${encodeURIComponent(e.repo)}/merge_requests/${e.num}`;
  const [mr, state] = await Promise.all([json("glab", ["api", base]), json("glab", ["api", `${base}/approval_state`]).catch(() => null)]);
  const approvals = await json("glab", ["api", `${base}/approvals`]).catch(() => null);
  const rules = (state?.rules ?? []).filter((r) => r.approvals_required > 0 || (r.approved_by ?? []).length)
    .map((r) => ({ name: r.name === "*" ? "Code owners" : r.name, given: (r.approved_by ?? []).length, needed: r.approvals_required }));
  const by = (approvals?.approved_by ?? []).map((a) => a.user?.name).filter(Boolean);
  const needed = approvals?.approvals_required ?? 0;
  const pl = mr.head_pipeline;
  const status = mr.detailed_merge_status;
  return {
    title: mr.title, url: mr.web_url, state: mr.state === "opened" ? "open" : mr.state === "merged" ? "merged" : "closed",
    draft: mr.draft, source: mr.source_branch, target: mr.target_branch, updated: mr.merged_at ?? mr.updated_at,
    ci: pl ? PIPELINE_CI[pl.status] ?? "running" : null,
    checks: pl ? [{ name: `Pipeline #${pl.iid ?? pl.id}`, status: PIPELINE_CI[pl.status] === "running" ? "running" : pl.status }] : [],
    pipeline: pl ? `${e.repo}:${pl.id}` : null,
    approvals: { given: by.length, needed, approved: Boolean(approvals?.approved), by, rules },
    ready: mr.state === "opened" && status === "mergeable",
    canAuto: mr.state === "opened" && status === "ci_still_running" && !mr.merge_when_pipeline_succeeds,
    auto: Boolean(mr.merge_when_pipeline_succeeds),
    checkingNow: ["checking", "unchecked", "approvals_syncing", "preparing"].includes(status),
    conflicts: Boolean(mr.has_conflicts), threadsOpen: mr.blocking_discussions_resolved === false,
    changesRequested: status === "requested_changes", behind: status === "need_rebase",
    // GitLab names one blocker at a time; a failed pipeline is worth saying alongside it.
    blockers: mr.state !== "opened" || status === "mergeable" ? []
      : [GITLAB_BLOCKER[status] ?? status.replace(/_/g, " "), ...(pl?.status === "failed" && status !== "ci_must_pass" ? ["Pipeline failed"] : [])],
  };
}

// GitHub check runs and commit statuses, as GitLab-style job statuses.
function ghCheckStatus(c) {
  if (c.__typename === "StatusContext") return { SUCCESS: "success", FAILURE: "failed", ERROR: "failed" }[c.state] ?? "running";
  if (c.status !== "COMPLETED") return "running";
  return { SUCCESS: "success", NEUTRAL: "success", SKIPPED: "skipped", CANCELLED: "canceled" }[c.conclusion] ?? "failed";
}
const GITHUB_BLOCKER = { BEHIND: "Behind its base branch", DIRTY: "Has conflicts", DRAFT: "Draft", UNKNOWN: "GitHub is checking", BLOCKED: "Blocked" };

async function readGitHub(e, methods) {
  const pr = await json("gh", ["pr", "view", e.num, "-R", e.repo, "--json",
    "title,url,state,isDraft,headRefName,baseRefName,updatedAt,mergedAt,mergeStateStatus,reviewDecision,latestReviews,statusCheckRollup,autoMergeRequest"]);
  const checks = (pr.statusCheckRollup ?? []).map((c) => ({ name: c.name ?? c.context ?? "check", status: ghCheckStatus(c) }));
  const ci = !checks.length ? null : checks.some((c) => c.status === "failed") ? "failed" : checks.some((c) => c.status === "running") ? "running" : "success";
  const by = (pr.latestReviews ?? []).filter((r) => r.state === "APPROVED").map((r) => r.author?.login).filter(Boolean);
  const approved = pr.reviewDecision === "APPROVED" || (!pr.reviewDecision && by.length > 0);
  const needed = pr.reviewDecision ? Math.max(1, by.length + (approved ? 0 : 1)) : 0;
  const open = pr.state === "OPEN";
  const mss = pr.mergeStateStatus;
  const blockers = [];
  if (open && !["CLEAN", "UNSTABLE", "HAS_HOOKS"].includes(mss)) {
    if (pr.reviewDecision === "CHANGES_REQUESTED") blockers.push("Changes requested");
    else if (pr.reviewDecision === "REVIEW_REQUIRED") blockers.push("Needs approval");
    if (ci === "failed") blockers.push("Checks failing");
    else if (ci === "running") blockers.push("Checks running");
    if (mss !== "BLOCKED" || !blockers.length) blockers.push(GITHUB_BLOCKER[mss] ?? mss.toLowerCase());
  }
  return {
    title: pr.title, url: pr.url, state: open ? "open" : pr.state === "MERGED" ? "merged" : "closed",
    draft: pr.isDraft, source: pr.headRefName, target: pr.baseRefName, updated: pr.mergedAt ?? pr.updatedAt,
    ci, checks, pipeline: null,
    approvals: { given: by.length, needed, approved, by, rules: [] },
    ready: open && ["CLEAN", "UNSTABLE", "HAS_HOOKS"].includes(mss),
    canAuto: open && mss === "BLOCKED" && ci === "running" && !pr.autoMergeRequest,
    auto: Boolean(pr.autoMergeRequest),
    checkingNow: mss === "UNKNOWN",
    conflicts: mss === "DIRTY", threadsOpen: false,
    changesRequested: pr.reviewDecision === "CHANGES_REQUESTED", behind: mss === "BEHIND",
    blockers, method: methods,
  };
}

// The merge method a repo allows, preferring a merge commit, then squash, then rebase.
async function githubMethod(repo) {
  const r = await json("gh", ["api", `repos/${repo}`]).catch(() => ({}));
  return r.allow_merge_commit !== false ? "merge" : r.allow_squash_merge ? "squash" : r.allow_rebase_merge ? "rebase" : "merge";
}

// What the gauge says first: the state, else the most pressing blocker.
function headline(s) {
  if (s.state === "merged") return "MERGED";
  if (s.state === "closed") return "CLOSED";
  if (s.draft) return "DRAFT";
  if (s.auto) return "AUTO-MERGE";
  if (s.ready) return "READY";
  if (s.ci === "failed") return "CI FAIL";
  const b = s.blockers[0] ?? "";
  if (/conflict/i.test(b)) return "CONFLICT";
  if (/changes requested/i.test(b)) return "CHANGES";
  if (/rebase|behind/i.test(b)) return "REBASE";
  if (s.ci === "running") return "CI RUN";
  if (/thread/i.test(b)) return "THREADS";
  if (/approval/i.test(b)) return "NEEDS APPR";
  return s.checkingNow ? "CHECKING" : "BLOCKED";
}

function fillOf(s) {
  if (s.state === "merged") return MERGED;
  if (s.state === "closed" || s.draft) return QUIET;
  if (s.ready || s.auto) return M.mp;
  if (s.ci === "failed" || s.blockers.some((b) => /conflict|changes requested/i.test(b))) return M.hp;
  return M.exp;
}

// The strip's current height in the layout (it survives reloads and session switches; the view's memory doesn't).
function layoutHeight(id) {
  const walk = (n) => n?.id === id ? n : (n?.children ?? []).map(walk).find(Boolean);
  return walk(layout())?.size?.px;
}

const POLL = { checking: 15000, open: 30000, settled: 300000 };
function nextDelay(states) {
  const open = states.filter((s) => s?.mr?.state === "open" || !s?.mr);
  if (!open.length) return POLL.settled;
  return open.some((s) => s?.mr && (s.mr.ci === "running" || s.mr.checkingNow)) ? POLL.checking : POLL.open;
}

export default class MergeRequests extends View {
  init(_props, cx) {
    this.state = {};    // entry key -> { mr, error }
    this.methods = {};  // GitHub repo -> merge method
    this.confirm = null; // { id, until }
    this.busy = {};      // entry key -> true while the merge call runs
    this.pending = {};   // entry key -> when a merge was accepted, until the host reports it merged
    this.message = {};   // entry key -> the last merge's error
    if (checking()) return;
    this.poll(cx);
  }

  // One loop for the life of this copy. It wakes every second (no fetch, no redraw) and
  // fetches the focused session's entries when the poll is due, or at once when the focused
  // session or its list changes, so switching sessions never waits out another's long delay.
  poll(cx) {
    cx.spawn(async (cx) => {
      let keys = null, due = 0;
      for (;;) {
        try {
          const entries = tracked();
          const now = Date.now();
          const k = `${focused()?.terminal}|${entries.map((e) => e.key).join(",")}`;
          if (window()?.visible !== false && entries.length && (k !== keys || now >= due)) {
            await Promise.all(entries.map((e) => this.fetch(e)));
            // A merge on its way through: look again soon, so the card turns to QUEST COMPLETE.
            due = Date.now() + (entries.some((e) => this.pending[e.key]) ? MERGE_POLL : nextDelay(entries.map((e) => this.state[e.key])));
            cx.notify();
          }
          keys = k;
        } catch { /* the next tick tries again */ }
        await cx.sleep(1000);
      }
    });
  }

  async fetch(e) {
    try {
      let mr;
      if (e.provider === "gl") mr = await readGitLab(e);
      else {
        this.methods[e.repo] ??= await githubMethod(e.repo);
        mr = await readGitHub(e, this.methods[e.repo]);
      }
      const was = this.state[e.key]?.mr?.state;
      this.state[e.key] = { mr, checked: Date.now() };
      if (this.pending[e.key] && mr.state !== "open") delete this.pending[e.key];
      else if (this.pending[e.key] && Date.now() - this.pending[e.key] > MERGE_WAIT) {
        delete this.pending[e.key];
        this.message[e.key] = `Still open ${MERGE_WAIT / 60000} minutes after merging; check ${e.provider === "gl" ? "GitLab" : "GitHub"}`;
      }
      if (was === "open" && mr.state === "merged") this.followMerge(e, mr);
    } catch (err) {
      this.state[e.key] = { ...this.state[e.key], error: String(err?.message ?? err).slice(0, 120), failed: Date.now() };
    }
  }

  name(e) {
    const repo = e.repo.split("/").pop();
    return `${repo} ${e.provider === "gl" ? "!" : "#"}${e.num}`;
  }

  // The strip's height: a card tall while anything is tracked, else the hint's 30px.
  resize(count) {
    const px = count ? CARD_H + 10 : COLLAPSED;
    if (!checking() && layoutHeight("mrs") !== px) run("layout.resize", { id: "mrs", px });
  }

  // MERGE (or AUTO-MERGE: merge once checks pass): the first click arms it for 3s, the second runs it.
  merge(e, auto, cx) {
    const id = `${auto ? "auto" : "merge"}-${e.key}`;
    if (this.confirm?.id !== id || Date.now() > this.confirm.until) {
      this.confirm = { id, until: Date.now() + 3000 };
      cx.timer.after(3100, (cx) => cx.notify());
      cx.notify();
      return;
    }
    this.confirm = null;
    this.busy[e.key] = true;
    delete this.message[e.key];
    cx.notify();
    cx.spawn(async (cx) => {
      const mr = this.state[e.key]?.mr;
      const r = e.provider === "gl"
        ? await exec("glab", ["api", "-X", "PUT", `projects/${encodeURIComponent(e.repo)}/merge_requests/${e.num}/merge`,
          ...(auto ? ["-f", "merge_when_pipeline_succeeds=true"] : [])], { timeout: 60000 }).catch((err) => ({ code: 1, stderr: String(err) }))
        : await exec("gh", ["pr", "merge", e.num, "-R", e.repo, `--${mr?.method ?? "merge"}`, ...(auto ? ["--auto"] : [])], { timeout: 60000 }).catch((err) => ({ code: 1, stderr: String(err) }));
      if (r.code !== 0) this.message[e.key] = (r.stderr || r.stdout || "Merge failed").trim().split("\n").pop().slice(0, 160);
      // Accepted: GitLab merges in the background, so the MR can read open for a while yet.
      // The card stays MERGING (disabled) until a fetch sees it merged. AUTO-MERGE only arms.
      else if (!auto) this.pending[e.key] = Date.now();
      delete this.busy[e.key];
      await this.fetch(e);
      cx.notify();
    });
  }

  // A GitLab MR that just merged: show the pipeline its target branch runs next, in the CI/CD
  // strip of the session that tracks the MR (its maple.pipelines label gets <project>@<target>).
  followMerge(e, mr) {
    if (e.provider !== "gl" || !e.terminal) return;
    const t = terminals().find((x) => x.address === e.terminal);
    const list = (t?.labels?.["maple.pipelines"] ?? "").split(",").filter((x) => x && x.split(/[:@]/)[0] !== e.repo);
    exec("hc", ["label", e.terminal, `maple.pipelines=${[...list, `${e.repo}@${mr.target}`].join(",")}`]);
  }

  // Put this MR's pipeline in the CI/CD strip (the focused session's maple.pipelines label).
  trackPipeline(entry) {
    const address = focused()?.terminal;
    const t = address && terminals().find((x) => x.address === address);
    if (!t) return;
    const project = entry.split(":")[0];
    const list = (t.labels?.["maple.pipelines"] ?? "").split(",").filter((x) => x && !x.startsWith(`${project}:`) && x !== project);
    exec("hc", ["label", address, `maple.pipelines=${[...list, entry].join(",")}`]);
  }

  // One quest objective: a small checkbox, ticked green when met, an empty box (red when
  // something failed, gray when not applicable) otherwise.
  pill(id, kind, text, tip, onClick) {
    return this.objective(id, kind, text, tip, onClick).el;
  }

  objective(id, kind, text, tip, onClick) {
    const look = { ok: ["#3d9a4a", "#3d9a4a", "\u2713", M.inkDim], wait: ["#ffffff", "#b07800", "", "#8a5a00"], bad: ["#ffffff", "#cc2211", "", "#cc2211"], none: ["#ffffff", "#9aa3ad", "", "#8a8676"] }[kind];
    return { kind, el: h_flex().id(id).flex_none().gap(4).items_center()
      .when(Boolean(tip), (el) => el.tooltip(tip))
      .when(Boolean(onClick), (el) => el.cursor_pointer().hover((st) => st.opacity(0.75)).on_click(onClick))
      .child(div().flex_none().size(11).bg(look[0]).border_1().border_color(look[1]).flex().items_center().justify_center()
        .font_family(PIXEL).font_bold().text_size(8).text_color("#ffffff").child(look[2]))
      .child(div().font_family(TEXT).text_size(11).text_color(look[3]).when(kind === "ok", (el) => el.line_through()).child(text)) };
  }

  // What merging needs, as pills, in the order people look: approvals, checks, conflicts, the rest.
  checklist(e, mr) {
    const a = mr.approvals;
    const id = (k) => `${k}-${e.key}`;
    const who = a.by.length ? `Approved by ${a.by.join(", ")}` : "No approvals yet";
    const pills = [];
    if (mr.changesRequested) pills.push(this.objective(id("appr"), "bad", "Changes requested", who));
    else if (a.approved || (a.needed && a.given >= a.needed)) pills.push(this.objective(id("appr"), "ok", a.needed ? `Get approved ${a.given}/${a.needed}` : "Get approved", who));
    else if (a.needed) pills.push(this.objective(id("appr"), "wait", `Get approved ${a.given}/${a.needed}`, [who, ...a.rules.map((r) => `${r.name}: ${r.given}/${r.needed}`)].join("\n")));
    else pills.push(this.objective(id("appr"), "none", "No approval needed", who));
    const failed = mr.checks.filter((c) => c.status === "failed").map((c) => c.name);
    const track = mr.pipeline ? () => this.trackPipeline(mr.pipeline) : null;
    const tip = mr.checks.map((c) => `${c.name}: ${c.status}`).join("\n") + (track ? "\nClick to show the pipeline in the CI/CD strip" : "");
    if (mr.ci === "failed") pills.push(this.objective(id("ci"), "bad", failed.length === 1 ? `${failed[0]} failed` : "Checks failed", tip, track));
    else if (mr.ci === "running") pills.push(this.objective(id("ci"), "wait", "Pass the checks (running)", tip, track));
    else if (mr.ci === "manual") pills.push(this.objective(id("ci"), "wait", "Pipeline waiting on a manual job", tip, track));
    else if (mr.ci === "success") pills.push(this.objective(id("ci"), "ok", "Pass the checks", tip, track));
    else pills.push(this.objective(id("ci"), "none", "No checks"));
    pills.push(mr.conflicts ? this.objective(id("conf"), "bad", "Resolve the conflicts") : this.objective(id("conf"), "ok", "No conflicts"));
    if (mr.threadsOpen) pills.push(this.objective(id("threads"), "bad", "Resolve the threads"));
    if (mr.behind) pills.push(this.objective(id("behind"), "wait", "Rebase onto the target"));
    if (mr.draft) pills.push(this.objective(id("draft"), "wait", "Mark as ready"));
    // Anything else GitLab or GitHub says blocks it.
    const said = /approv|pipeline|check|conflict|thread|rebase|behind|draft|changes requested/i;
    mr.blockers.filter((b) => !said.test(b)).forEach((b, i) => pills.push(this.objective(id(`b${i}`), /checking/i.test(b) ? "wait" : "bad", b)));
    return pills;
  }

  // The quest mark for the row: lightbulb when it can merge, closed book once merged, else the open book.
  questIcon(mr) {
    const which = mr.state === "merged" ? "done" : mr.ready || mr.auto ? "ready" : "progress";
    return div().flex_none().size(44).flex().items_center().justify_center()
      .when(mr.state === "closed", (el) => el.opacity(0.45))
      .child(image(QUEST_ICON[which]).size(44));
  }

  // Quest progress: objectives met over objectives, as a thin EXP gauge.
  progress(objectives) {
    const done = objectives.filter((o) => o.kind === "ok").length;
    const total = objectives.filter((o) => o.kind !== "none").length || 1;
    return h_flex().flex_none().w_full().gap(6).items_center()
      .child(div().flex_none().font_family(PIXEL).text_size(7).text_color(M.inkDim).child("QUEST PROGRESS"))
      .child(div().relative().flex_1().h(8).bg(M.gaugeBack).border_1().border_color("#000000").overflow_hidden()
        .child(div().absolute().left(0).top(0).bottom(0).w(`${(done / total) * 100}%`).overflow_hidden()
          .child(gradient(...(done >= total ? M.mp : M.exp), 90))))
      .child(div().flex_none().font_family(PIXEL).text_size(7).text_color(M.inkDim).child(`${done}/${total}`));
  }

  // The big button: MERGE when it can merge, AUTO-MERGE while checks run, else gray with the reason.
  mergeButton(e, mr) {
    // A finished quest gets the stamp instead of a button.
    if (mr.state !== "open") return div().flex_none().w(112).h(28).flex().items_center().justify_center()
      .font_family(PIXEL).font_bold().text_size(9).text_color(mr.state === "merged" ? "#2a62c9" : "#8a8676")
      .child(mr.state === "merged" ? "QUEST COMPLETE" : "ABANDONED");
    const auto = !mr.ready && mr.canAuto;
    const can = mr.ready || auto;
    const armed = this.confirm?.id === `${auto ? "auto" : "merge"}-${e.key}` && Date.now() <= this.confirm.until;
    const working = Boolean(this.busy[e.key] || this.pending[e.key]);
    const method = e.provider === "gh" && mr.method && mr.method !== "merge" ? ` (${mr.method})` : "";
    const word = working ? "MERGING..." : armed ? "CLICK TO CONFIRM" : mr.auto ? "AUTO-MERGE ON" : auto ? "AUTO-MERGE" : "MERGE";
    return div().id(`merge-${e.key}`).relative().flex_none().w(112).h(28).rounded(4).overflow_hidden()
      .border_1().border_color(can && !working ? "#1d5c1d" : "#555c66").flex().items_center().justify_center()
      .when(can && !working && !mr.auto, (b) => b.cursor_pointer().hover((st) => st.opacity(0.85)).on_click((_ev, cx) => this.merge(e, auto, cx)))
      .tooltip(working ? `${e.provider === "gl" ? "GitLab" : "GitHub"} is merging it` : mr.auto ? "Merges by itself once the checks pass"
        : can ? `${auto ? "Merge once the checks pass" : `Merge ${mr.source} into ${mr.target}${method}`}. Click twice.`
        : `Can't merge yet: ${mr.blockers.join(", ") || "not ready"}`)
      .child(gradient(...(armed ? M.hp : can && !mr.auto && !working ? GREEN : QUIET)))
      .child(div().absolute().top(0).left(0).right(0).h("45%").bg("#ffffff38"))
      .child(div().relative().font_family(PIXEL).font_bold().text_size(armed ? 7 : 9).text_color(can && !working ? "#ffffff" : "#e8eaee").child(word));
  }

  // A quest notice card: the quest mark and the repo tag, the MR title, its objectives one per
  // line, the quest progress gauge, then OPEN and MERGE (or the QUEST COMPLETE stamp).
  card(e) {
    const s = this.state[e.key] ?? {};
    const mr = s.mr;
    const card = v_flex().id(`card-${e.key}`).flex_none().w(CARD_W).h(CARD_H).p(6).gap(4).rounded(5)
      .bg("#f8f6ec").border_1().border_color(M.grid);
    if (!mr) return card.child(div().font_family(TEXT).text_size(11).text_color(s.error ? "#cc2211" : M.inkDim)
      .child(s.error ? `${this.name(e)}: ${s.error}` : `${this.name(e)}: loading\u2026`));
    const host = e.provider === "gl" ? "GitLab" : "GitHub";
    const when = mr.state === "open" ? `${ago(mr.updated)} ago` : `${mr.state} ${ago(mr.updated)} ago`;
    const objectives = mr.state === "open" ? this.checklist(e, mr) : [];
    const fill = fillOf(mr);
    return card
      .tooltip(`${mr.title}\n${mr.source} \u2192 ${mr.target} \u00b7 updated ${when}${s.error ? `\nLast error: ${s.error}` : ""}`)
      .child(h_flex().flex_none().gap(6).items_center()
        .child(this.questIcon(mr))
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(h_flex().min_w(0).child(div().max_w_full().px(4).h(14).flex().items_center().rounded(2).bg(M.frameEdge)
            .truncate().font_family(PIXEL).text_size(7).text_color("#ffffff").child(this.name(e).toUpperCase())))
          .child(h_flex().gap(5).items_center()
            .child(div().relative().flex_none().px(5).h(13).flex().items_center().rounded(2).overflow_hidden().border_1().border_color("#000000")
              .child(gradient(fill[0], fill[1]))
              .child(div().relative().font_family(PIXEL).font_bold().text_size(7).text_color("#ffffff").child(this.pending[e.key] && mr.state === "open" ? "MERGING" : headline(mr))))
            .child(div().truncate().font_family(TEXT).text_size(10).text_color(s.error && s.failed > (s.checked ?? 0) ? "#cc2211" : M.inkDim)
              .child(s.error && s.failed > (s.checked ?? 0) ? "refresh failed" : `checked ${s.checked ? clock(s.checked) : "-"}`)))))
      .child(div().flex_none().h(34).overflow_hidden().whitespace_normal().font_family(TEXT).font_bold().text_size(12).text_color(M.ink).child(mr.title))
      .child(v_flex().id(`obj-${e.key}`).flex_1().min_h(0).gap(2).overflow_y_scroll()
        .children(objectives.map((o) => o.el))
        .when(Boolean(this.message[e.key]), (el) => el.child(this.pill(`err-${e.key}`, "bad", this.message[e.key])))
        .when(mr.state !== "open", (el) => el.child(div().font_family(TEXT).text_size(11).text_color(M.inkDim).child(`${mr.source} \u2192 ${mr.target}`))))
      .when(mr.state === "open", (el) => el.child(this.progress(objectives)))
      .child(h_flex().flex_none().gap(6).items_center()
        .child(div().id(`open-${e.key}`).flex_none().px(6).h(22).flex().items_center().rounded(3).cursor_pointer()
          .border_1().border_color(M.titleLine).bg("#ffffff").text_color("#2a62c9").hover((st) => st.bg("#e3efff"))
          .tooltip(`Open in ${host}`).on_click(() => exec("open", [mr.url]))
          .child(div().font_family(PIXEL).text_size(8).child("OPEN \u2197")))
        .child(div().flex_1())
        .child(this.mergeButton(e, mr)));
  }

  render(cx) {
    const entries = tracked();
    this.resize(entries.length);
    return h_flex().id("mrs").relative().size_full().min_w(0).px(4).gap(6).items_center()
      .border_t(1).border_color("#000000")
      .child(stripBackdrop())
      .child(h_flex().relative().flex_none().h(COLLAPSED - 9).w(44).justify_center().items_center().rounded(3).bg("#111111")
        .when(entries.length > 0, (el) => el.h(CARD_H))
        .child(div().font_family(PIXEL).font_bold().text_size(8).text_color("#ffcc00").child("MR")))
      .when(!entries.length, (el) => el.child(notice(this, HINT)))
      .when(entries.length > 0, (el) => el.child(h_flex().id("mr-cards").relative().flex_1().min_w(0).h_full().gap(6).items_center().overflow_x_scroll()
        .children(entries.map((e) => this.card(e)))));
  }
}

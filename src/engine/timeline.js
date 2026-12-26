// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import { DECISION, PHASES, PROOF } from "./palette.js";

// The timeline: how the thinking moved over a run. Your moves on top, test runs
// under them, one lane per decision (proposed → approved → changed, tied to what caused
// it → proven or failed → rejected), and the phases underneath. It reads the same timed
// event stream the server streams and records ({ t, type, … }); the demo synthesizes
// one. Pure functions, so `node --test` can run them on the saved recordings:
//
//   buildTimeline(events, model) → what happened when, and where on the axis it sits
//   timeToX(tl, t), xToTime(tl, x) → the time axis, long idle gaps compressed

export const TL = {
  X0: 220, // time starts here; the lane labels sit to the left of it
  WIDTH: 940, // the axis aims for about this width…
  PPS: [4, 14], // …at 4 to 14 px per second
  GAP: 15000, // idle longer than this (reading the plan, a pending permission)…
  BREAK: 46, // …is drawn this wide, with a break marker
};

export const fmt = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The gist of what the user asked, for "changed because you said…" (the server's rule).
export const gist = (s) => {
  const t = String(s ?? "").replace(/^About [DQA]\d+ \(.*?\):\s*/s, "").replace(/\*\*/g, "").trim();
  return t.length > 140 ? `${t.slice(0, 139)}…` : t;
};
export function describeEdit(d) {
  switch (d.kind) {
    case "rename": return `Rename ${d.from} → ${d.to}`;
    case "remove": return `Remove ${d.name}`;
    case "add": return `Add ${d.name}`;
    case "link": return `Connect ${d.fromName} → ${d.toName}`;
    case "unlink": return `Disconnect ${d.fromName} → ${d.toName}`;
    case "note": return `Note “${d.text}”`;
    case "reject": return `Reject ${d.label} (${d.title})`;
    case "choose": return `${d.label} → ${d.to}`;
    case "answer": return `${d.label}: ${d.text}`;
    case "sticker": return `${STICKER_WORD[d.sticker] ?? d.sticker} on ${d.decision ? `${d.label} (${d.title})` : d.name}`;
    default: return d.kind ?? "";
  }
}

// What a board edit changes, read from what was edited: boxes and arrows are the
// architecture, diamonds are decisions, notes are scope.
export const AREAS = {
  architecture: { icon: "▢", label: "Architecture" },
  decision: { icon: "◇", label: "Decision" },
  scope: { icon: "✐", label: "Scope" },
};
// A sticker: Keep this is a constraint on the task (scope); Why? and Not needed are about what
// they're stuck on, a decision or a part.
export const areaOf = (d) =>
  d.kind === "sticker"
    ? d.sticker === "keep" ? "scope" : d.decision ? "decision" : "architecture"
    : ["reject", "choose", "answer"].includes(d.kind) ? "decision" : d.kind === "note" ? "scope" : "architecture";
// What each steering sticker says, as the panel and the log write it.
export const STICKER_WORD = { why: "Why?", drop: "Not needed", keep: "Keep this" };

// A command that runs tests (the server's family of runners). Matched on the command,
// not on "test" alone, so `cat test/*.js` isn't a test run.
const TEST_CMD = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\bnode\s+--test\b|\bpytest\b|\bpython3?\s+-m\s+(pytest|unittest)\b|\b(jest|vitest|mocha)\b|\bgo\s+test\b|\bcargo\s+(test|nextest)\b|\bmake\s+(test|check)\b|\b(rspec|phpunit|tox|ctest)\b|\bdeno\s+test\b|\b(mvn|gradlew?)\s+test\b/;
// A result line only a test runner prints (TAP, node's spec reporter, Jest, pytest, go).
const TEST_LINE = /^(not )?ok \d+\b|^#\s*(pass|fail|tests|duration_ms)\b|^ℹ\s*(pass|fail|tests|duration_ms)\b|^[✔✓✖✕×]\s|\b\d+ (passed|failed)\b|^Tests:\s|^--- (PASS|FAIL)/;
// Recordings from before the server counted per-test results kept only a command's last
// line, so `npm test | grep …` "passed" with a test failing. The agent says so right after.
const SAYS_FAILED = /\b(tests?|assertions?|checks?|specs?|cases?)\b[^.!?\n]{0,80}?\b(fail(?:ed|s|ing)?|broke|broken|errored)\b|\b(fail(?:ed|s|ing)?|broke)\b[^.!?\n]{0,20}\btests?\b/i;
const NEGATED = /\b(no|none|nothing|zero|0|never|without|didn't|did not|doesn't|don't|won't)\b/i;
export const saysFailed = (text) => String(text ?? "").split(/(?<=[.!?])\s+|\n/).some((s) => SAYS_FAILED.test(s) && !NEGATED.test(s));

// Lifecycle noise: an idle or server stop after the run ended isn't part of the story.
const quiet = (e) => ["meta", "meta-update", "decision", "closed"].includes(e.type) || (e.type === "stopped" && e.reason !== "user");

export function buildTimeline(events = [], model = null) {
  const evs = events.filter((e) => e && Number.isFinite(e.t) && !quiet(e));
  const tl = { duration: 0, end: 0, pps: TL.PPS[1], segments: [], breaks: [], ticks: [], you: [], tests: [], lanes: [], phases: [], complete: null, approvals: [], changes: 0 };
  if (!evs.length) return tl;

  const byId = new Map();
  const cmds = new Map(); // toolUseId → { t, label } for every command
  const testOf = new Map(); // toolUseId → index in tl.tests
  let phase = null; // the board's phase, which decides proposed vs accepted
  let approved = false;
  let steer = null; // the You mark steering this turn: chat/revise/edits since the last gate or done
  let lastResult = null; // { t, i } of the latest test run's result
  let reading = null; // { i, text }: what the agent says after a test run (old recordings)

  const startEv = events.find((e) => e?.type === "start");
  const brief = startEv?.text ?? events.find((e) => e?.type === "meta")?.brief ?? "";
  tl.you.push({ t: 0, kind: "start", label: "start", text: brief, msg: startEv?.msg ?? null });

  const doneReading = () => {
    if (reading && saysFailed(reading.text)) Object.assign(tl.tests[reading.i], { ok: false, inferred: true });
    reading = null;
  };
  const point = (lane, t, mark) => {
    lane.path.push({ t, state: lane.state, approved, mark });
  };
  const mark = (lane, m) => {
    lane.marks.push(m);
    point(lane, m.t, lane.marks.length - 1);
    return lane.marks.length - 1;
  };
  const addTest = (id) => {
    const c = cmds.get(id);
    tl.tests.push({ t: c.t, ok: null, label: c.label, toolUseId: id });
    testOf.set(id, tl.tests.length - 1);
    return tl.tests.length - 1;
  };
  const closePhase = (t) => {
    const cur = tl.phases.at(-1);
    if (cur && cur.to == null) cur.to = t;
  };

  // What made a choice change: the server says (cause), or, for older recordings and the demo,
  // whichever came last: something you said this turn, or a failed check of it.
  const causeOf = (op, lane) => {
    const lastYou = () => [...tl.you].reverse().find((y) => ["chat", "revise", "edits"].includes(y.kind));
    const k = lane.marks.findLastIndex((m) => m.kind === "proof" && m.proof === "fail");
    const failed = lane.proof === "fail" ? lane.marks[k] ?? { t: 0 } : null;
    const who = op.cause ?? (failed && !(steer && steer.t > failed.t) ? "test" : steer ? "you" : null);
    if (who === "you") {
      const y = steer ?? lastYou();
      return { who: "you", text: op.cause_text ?? gist(y?.text), you: y ? tl.you.indexOf(y) : null };
    }
    if (who === "test") return { who: "test", text: op.cause_text ?? lane.marks[k]?.by ?? "", mark: k === -1 ? null : k, test: lane.marks[k]?.test ?? null };
    return null;
  };

  const decision = (op, t) => {
    if (!op.id) return;
    let lane = byId.get(op.id);
    if (!lane) {
      if (!op.title && !op.chose) return; // an update to a decision that was never made
      const inPlanning = !phase || phase === "planning";
      const state = DECISION[op.state] ? op.state : inPlanning ? "proposed" : "accepted";
      lane = { id: op.id, n: tl.lanes.length + 1, title: op.title ?? op.id, chose: op.chose ?? "", state, proof: null, marks: [], path: [] };
      tl.lanes.push(lane);
      byId.set(op.id, lane);
      mark(lane, { t, kind: state, state, chose: lane.chose });
    } else {
      const changed = op.chose && op.chose !== lane.chose;
      if (changed) {
        const cause = causeOf(op, lane);
        const was = lane.chose;
        lane.chose = op.chose;
        lane.state = DECISION[op.state] ? op.state : "changed";
        lane.proof = null; // a new choice hasn't been checked yet
        mark(lane, { t, kind: "changed", state: lane.state, was, chose: op.chose, cause });
        tl.changes++;
      } else if (DECISION[op.state] && op.state !== lane.state) {
        lane.state = op.state;
        mark(lane, { t, kind: op.state, state: op.state });
      }
    }
    if (op.title) lane.title = op.title;
    // A rejected decision has nothing left to prove (the server doesn't tick those either).
    if (PROOF[op.proof] && op.proof !== lane.proof && lane.state !== "rejected") {
      // Ticked by the server from test output (older recordings didn't say so: a bare proof
      // landing right after a test run's result is one).
      const fromTests = !!op.fromTests || (!op.chose && !op.title && !!lastResult && t - lastResult.t <= 250);
      lane.proof = op.proof;
      mark(lane, { t, kind: "proof", state: lane.state, proof: op.proof, by: op.proof_by ?? "", fromTests, test: fromTests ? lastResult?.i ?? null : null });
    }
  };

  const user = (e) => {
    const i = tl.you.length;
    const edits = e.edits ?? [];
    const y = { t: e.t, kind: e.kind, label: "", text: e.text ?? "", edits: edits.length, msg: e.msg ?? null };
    // label: in words, for hovers and tests; tag: the few characters the canvas shows beside the glyph.
    switch (e.kind) {
      case "approve":
        y.label = edits.length ? `approved +${edits.length}` : "approved";
        if (edits.length) y.tag = `+${edits.length}`;
        break;
      case "chat": {
        const n = /^About D(\d+)\b/.exec(y.text)?.[1];
        const target = n && tl.lanes.find((l) => l.n === +n);
        if (target) y.target = target.id;
        const qa = /^About ([QA])(\d+)\b/.exec(y.text);
        if (qa) y.reply = true;
        y.label = target ? `challenged D${n}` : qa ? `${qa[1] === "Q" ? "answered" : "corrected"} ${qa[1]}${qa[2]}` : "said";
        y.tag = target ? `D${n}` : qa ? `${qa[1]}${qa[2]}` : null;
        break;
      }
      case "revise":
      case "edits":
        y.label = `${edits.length} edit${edits.length === 1 ? "" : "s"}`;
        y.text = edits.map(describeEdit).join("; ");
        break;
      case "permission":
        y.decision = e.decision;
        y.label = { allow: "allowed", "allow-all": "allowed all", deny: "denied" }[e.decision] ?? "answered";
        y.text = e.detail ?? "";
        break;
      default:
        y.label = e.kind ?? "";
    }
    tl.you.push(y);
    if (["chat", "revise", "edits"].includes(e.kind) || (e.kind === "approve" && edits.length)) steer = y;
    // Deleting a diamond on the board rejects it.
    for (const d of edits) {
      const lane = d.kind === "reject" && byId.get(d.decision);
      if (!lane || lane.state === "rejected") continue;
      lane.state = "rejected";
      mark(lane, { t: e.t, kind: "rejected", state: "rejected", cause: { who: "you", text: y.text, you: i } });
    }
    if (e.kind === "approve") {
      approved = true;
      tl.approvals.push({ t: e.t, you: i });
      for (const lane of tl.lanes) {
        if (lane.state === "rejected") continue;
        if (lane.state === "proposed") {
          lane.state = "accepted";
          mark(lane, { t: e.t, kind: "accepted", state: "accepted", you: i });
        } else point(lane, e.t, null); // a changed lane turns solid too
      }
    }
  };

  for (const e of evs) {
    switch (e.type) {
      case "op":
        if (e.op?.op === "decision") decision(e.op, e.t);
        else if (e.op?.op === "phase") {
          const key = e.op.name;
          if (key === "complete") {
            closePhase(e.t);
            tl.complete = e.t;
          } else if (PHASES.some((p) => p.key === key) && !(tl.phases.at(-1)?.to == null && tl.phases.at(-1)?.key === key)) {
            closePhase(e.t);
            tl.complete = null;
            // The run starts in plan mode, so planning begins with it.
            tl.phases.push({ key, from: !tl.phases.length && key === "planning" ? 0 : e.t, to: null });
          }
          phase = key;
        }
        break;
      case "user":
        doneReading();
        user(e);
        break;
      case "activity":
        doneReading();
        if (e.kind === "command") {
          cmds.set(e.toolUseId, { t: e.t, label: e.label ?? "" });
          if (TEST_CMD.test(e.label ?? "")) addTest(e.toolUseId);
        }
        break;
      case "activity-result": {
        let i = testOf.get(e.toolUseId);
        if (i == null && cmds.has(e.toolUseId) && (e.tests || TEST_LINE.test(e.summary ?? ""))) i = addTest(e.toolUseId);
        if (i == null) break;
        const k = tl.tests[i];
        k.t = e.t; // the tick sits where the result came back
        k.ok = e.ok !== false; // the server counts a failing test as a failed run
        if (e.tests) Object.assign(k, { pass: e.tests.pass, fail: e.tests.fail });
        else if (k.ok) reading = { i, text: "" };
        lastResult = { t: e.t, i };
        break;
      }
      case "text":
        if (reading && reading.text.length < 600) reading.text += e.text ?? "";
        break;
      case "gate":
      case "done":
        doneReading();
        steer = null;
        break;
      case "permission":
        doneReading();
        break;
      case "stopped":
        tl.you.push({ t: e.t, kind: "stop", label: "stopped", text: "" });
        break;
    }
  }
  doneReading();

  // ---- the time axis: linear, except idle gaps longer than TL.GAP ----
  const times = [...new Set([0, ...evs.map((e) => e.t)])].sort((a, b) => a - b);
  const end = times.at(-1);
  const gaps = [];
  let active = 0;
  for (let i = 1; i < times.length; i++) {
    const d = times[i] - times[i - 1];
    if (d > TL.GAP) gaps.push([times[i - 1], times[i]]);
    else active += d;
  }
  const pps = clamp((TL.WIDTH - gaps.length * TL.BREAK) / Math.max(1, active / 1000), ...TL.PPS);
  let x = TL.X0, from = 0;
  const seg = (a, b, w, gap) => {
    tl.segments.push({ from: a, to: b, x0: x, x1: x + w, gap });
    x += w;
  };
  for (const [a, b] of gaps) {
    seg(from, a, ((a - from) / 1000) * pps, false);
    seg(a, b, TL.BREAK, true);
    tl.breaks.push({ from: a, to: b });
    from = b;
  }
  seg(from, end, ((end - from) / 1000) * pps, false);
  Object.assign(tl, { duration: end, end, pps });

  // mm:ss ticks, at a step that leaves room for the labels, never inside a break.
  const step = ([5, 10, 15, 30, 60, 120, 300, 600, 900, 1800].find((s) => s * pps >= 70) ?? 3600) * 1000;
  const breakXs = tl.segments.filter((s) => s.gap).map((s) => (s.x0 + s.x1) / 2);
  for (const s of tl.segments) {
    if (s.gap) continue;
    for (let t = Math.ceil(s.from / step) * step; t <= s.to; t += step) {
      const tx = timeToX(tl, t);
      if (tl.ticks.length && tx - tl.ticks.at(-1).x < 56) continue;
      if (breakXs.some((bx) => Math.abs(bx - tx) < 50)) continue;
      tl.ticks.push({ t, x: tx, label: fmt(t) });
    }
  }

  closePhase(tl.complete ?? end);
  for (const lane of tl.lanes) lane.title = model?.decisions?.[lane.id]?.title ?? lane.title;
  return tl;
}

// Time (ms since the run started) → x on the canvas, and back.
export function timeToX(tl, t) {
  const segs = tl.segments;
  if (!segs.length) return TL.X0;
  if (t <= segs[0].from) return segs[0].x0;
  for (const s of segs) if (t <= s.to) return s.to === s.from ? s.x1 : s.x0 + ((t - s.from) / (s.to - s.from)) * (s.x1 - s.x0);
  return segs.at(-1).x1;
}

export function xToTime(tl, x) {
  const segs = tl.segments;
  if (!segs.length) return 0;
  if (x <= segs[0].x0) return segs[0].from;
  for (const s of segs) if (x <= s.x1) return s.x1 === s.x0 ? s.to : s.from + ((x - s.x0) / (s.x1 - s.x0)) * (s.to - s.from);
  return segs.at(-1).to;
}

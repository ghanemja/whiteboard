// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// What the interface shows, worked out from the session: pure, so `node --test` can run it.
import { buildReview } from "../engine/review.js";
import { split } from "../engine/board.js";

export const STAGE = { planning: "Planning", implementation: "Building", verification: "Verifying", deployment: "Shipping", complete: "Finished" };
export const STATUS_WORD = { building: "building", built: "built", verified: "checked", failed: "failed", live: "live" };
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const clip = (s, n) => (String(s ?? "").length > n ? `${String(s).slice(0, n - 1).trimEnd()}…` : String(s ?? ""));

// "Eval: 41 of 50 answer pages found" → { got: 41, of: 50 }; the target from "at least 45 of 50".
export function score(d) {
  const m = /(\d+)\s*(?:of|\/|out of)\s*(\d+)/i.exec(d.proof_by ?? "");
  if (!m || !+m[2] || +m[1] > +m[2]) return null;
  const t = /(\d+)\s*(?:of|\/|out of)\s*(\d+)/i.exec(d.verify ?? "");
  return { got: +m[1], of: +m[2], need: t && t[2] === m[2] ? +t[1] : null };
}

// The start of a choice, up to its first comma or bracket: "~500-token chunks, each tagged…".
const gist = (t) => /^[^,;(]{6,}/.exec(t)?.[0].trim() ?? t;

// The label above a part: { mark, text, tone: "plain" | "need" | "bad" | "mine" }, or null for none.
export function chipOf(board, node, lids = []) {
  const m = board.model;
  if (node.removing) return { mark: "", text: "You’re removing this", tone: "mine" };
  if (node.added) return { mark: "", text: "You added this", tone: "mine" };
  const ds = lids.map(split).filter(([k]) => k === "decision").map(([, id]) => m.decisions[id]);
  let all = lids.filter((l) => !(l.startsWith("question:") && m.questions[split(l)[1]].kind === "assumption" && lids.length > 1));
  const need = lids.filter((l) => board.needsYou(l));
  if (ds.length) all = all.filter((l) => l.startsWith("decision:") || board.needsYou(l)); // an answered question speaks through its decision
  const failed = ds.filter((d) => d.proof === "fail" && board.chosen(d) === d.chose);
  if (failed.length) {
    const s = score(failed[0]);
    return failed.length > 1 ? { mark: failed.length, text: "failed", tone: "bad" } : { mark: `D${failed[0].n}`, text: s ? `Failed, ${s.got} of ${s.of}` : "Failed its check", tone: "bad" };
  }
  if (need.length) return need.length > 1 ? { mark: need.length, text: "need you", tone: "need" } : { mark: tag(m, need[0]), text: "Needs you", tone: "need" };
  if (!all.length) return node.edited ? { mark: "", text: "You renamed this", tone: "mine" } : null;
  if (all.length > 1) {
    const passed = ds.length && ds.every((d) => d.proof === "pass");
    return passed ? { mark: ds.length, text: "passed", tone: "plain" } : { mark: all.length, text: "decisions", tone: "plain" };
  }
  const [kind, id] = split(all[0]);
  if (kind === "question") {
    const q = m.questions[id];
    return { mark: tag(m, all[0]), text: board.answerTo(q) ?? (q.kind === "assumption" ? "Assumption" : q.text), tone: "plain" };
  }
  const d = m.decisions[id];
  return { mark: `D${d.n}`, text: d.proof === "pass" ? "Passed" : gist(board.chosen(d)), tone: "plain" };
}
export function tag(m, lid) {
  const [kind, id] = split(lid);
  const q = m.questions[id], d = m.decisions[id];
  return kind === "question" ? (q ? `${q.kind === "question" ? "Q" : "A"}${q.n}` : "") : d ? `D${d.n}` : "";
}

// What it asked or assumed only in its messages, not on the board.
export function inPassing(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role !== "agent") continue;
    let para = [];
    const flush = () => {
      if (!para.some((it) => [...it.ids].some((l) => l.startsWith("question:")))) for (const it of para) if (it.asks || it.assumes) out.push({ id: it.id, text: it.text, kind: it.asks ? "asks" : "assumes" });
      para = [];
    };
    for (const it of m.items) {
      if (it.type === "s" && !it.live) para.push(it);
      else if (it.type !== "s") flush();
    }
    flush();
  }
  return out;
}

export function finished(s) {
  if (!s.transcript.messages.length) return false;
  if (s.mode === "replay") return !s.state.replaying;
  if (s.mode === "agent") return !!s.result && !s.answered && !s.mapReady && !s.state.busy && s.stage !== "planning";
  return s.board.model.phase === "complete" && !s.state.busy;
}

export const lastTest = (s) => (s.board.tl?.tests ?? []).filter((k) => k.ok != null).at(-1) ?? null;

export function reviewOf(s) {
  const messages = s.transcript.messages, said = new Map();
  for (const m of messages) for (const it of m.items) if (it.type === "s") said.set(it.id, it.text);
  return buildReview({
    model: s.board.model,
    claims: [...s.receipts()].map(([id, r]) => ({ id, text: said.get(id) ?? "", ...r })),
    passing: inPassing(messages),
    changes: s.changes ? [...s.changes.values()] : null,
    commits: s.commits,
    lastTest: lastTest(s),
    denied: messages.filter((m) => m.role === "you" && m.kind === "permission" && m.decision === "deny").map((m) => m.detail),
  });
}

// The one main button, and at most one quieter one beside it: { key, text }.
export function mainAction(s, { msg = "" } = {}) {
  const b = s.board, st = s.state, edits = b.diff(), todo = b.todo();
  if (s.mode === "replay") {
    if (!st.replaying) return { main: { key: "keep", text: "Carry on from here" }, side: { key: "review", text: "Review" } };
    return { main: { key: "play", text: st.paused ? "Play" : "Pause" }, side: { key: "end", text: "Skip to the end" } };
  }
  if (msg.trim()) return { main: { key: "send", text: "Send" } };
  if (s.awaitingApproval) {
    if (todo.length) return { main: { key: "next", text: todo.length === 1 && todo[0].startsWith("question:") ? "Answer 1 question" : `Review ${todo.length} that need${todo.length === 1 ? "s" : ""} you` }, side: { key: "approve", text: "Approve as it is" } };
    return { main: { key: "approve", text: "Approve and build" }, side: edits.length ? { key: "edits", text: "Update the plan first" } : null };
  }
  if (edits.length) return { main: { key: "edits", text: `Send ${plural(edits.length, "change")}` } };
  if (st.busy) {
    const stop = s.mode === "agent" ? { key: "stop", text: b.model.phase && b.model.phase !== "planning" ? "Stop building" : "Stop" } : { key: "pause", text: st.paused ? "Carry on" : "Pause" };
    return { main: stop, side: s.mode === "demo" && !st.paused ? { key: "fast", text: "Skip ahead" } : null };
  }
  const failed = Object.values(b.model.decisions).filter((d) => d.proof === "fail" && d.state !== "rejected");
  if (failed.length) return { main: { key: "fix", text: "Fix and test again" }, side: { key: "review", text: "Review" } };
  if (finished(s)) return { main: { key: "review", text: "Review what changed" } };
  return { main: { key: "send", text: "Send" } };
}

// What the agent is doing or last said, in one line.
export function nowLine(s) {
  const st = s.state, said = s.transcript.messages.findLast((m) => m.role === "agent")?.items.findLast((it) => it.type === "s" && it.text.trim())?.text ?? "";
  const last = s.transcript.messages.at(-1);
  if (last?.role === "notice") return last.text;
  if (st.thinking) return `Thinking${st.thinkingFor > 2 ? `, ${st.thinkingFor}s` : ""}`;
  if (s.awaitingApproval) return "The plan is ready. Nothing is built until you approve.";
  return plain(st.busy && s.caption ? s.caption : said);
}
export const plain = (t) => String(t ?? "").replace(/\*\*|`/g, "").trim();

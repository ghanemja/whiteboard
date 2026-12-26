// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The board: what the agent has drawn (the model) and what you've changed on it and not sent yet
// (the edits). Pure state, no drawing: the interface (src/ui) and the exports (src/files) both
// read it, and `node --test` runs it. It applies the agent's board ops one by one, and diff()
// says what you changed, in the shapes the agent and the decision log already understand.
import { DECISION, PHASES, PROOF } from "./palette.js";
import { buildTimeline } from "./timeline.js";
import { parseColumns, parseLinks, parseSteps, sentenceCase } from "./views.js";
import { mergeClass } from "./uml.js";

export const STATUSES = ["planned", "building", "built", "verified", "failed", "live"];
export const KINDS = ["client", "service", "data", "external", "queue", "test", "user"];
const TASKS = ["todo", "building", "done", "failed"];
const QSTATES = ["open", "answered", "confirmed", "corrected"];

// A list the agent sent: an array, or comma separated text. A comma inside brackets stays put:
// "chunks(id, page), search(q)" is two things.
const list = (v) => (Array.isArray(v) ? v : typeof v === "string" ? commas(v) : []).map((s) => String(s).trim()).filter(Boolean);
function commas(s) {
  const out = [""];
  let deep = 0;
  for (const c of s) {
    if ("([{".includes(c)) deep++;
    if (")]}".includes(c)) deep = Math.max(0, deep - 1);
    if (c === "," && !deep) out.push("");
    else out[out.length - 1] += c;
  }
  return deep ? s.split(",") : out; // a bracket never closed: don't swallow the rest
}

const emptyModel = () => ({ project: "", goal: null, phase: null, slots: {}, tasks: {}, nodes: {}, edges: {}, notes: [], decisions: {}, questions: {}, flows: {}, tables: {}, parts: {}, classes: {}, unowned: [], kept: [] });

export class Board {
  constructor({ onPhase, onChange } = {}) {
    this.onPhase = onPhase;
    this.onChange = onChange;
    this.reset();
  }

  reset() {
    this.model = emptyModel();
    this.edits = []; // what you changed: { key, kind, …, sent? }, oldest first
    this.replies = new Map(); // lid → { sticker, text }: the agent's answers to Ask why, Not needed, Keep this
    this.stickers = new Map(); // sent and not settled yet: elId → edit
    this.hl = new Set(); // what the agent is talking about now, or what you point at
    this.changes = []; // the repo's changed files, from git
    this.reviewing = false;
    this.tl = null;
    this.tlNow = 0;
    this.seq = 0;
  }
  async init() {}

  // ---- the agent's ops: each returns the logical ids it touched ----
  apply(a) {
    switch (a.op) {
      case "project": return this.setTitle(a.name, a.goal);
      case "decision": return this.setDecision(a);
      case "question":
      case "assumption": return this.setQuestion(a);
      case "phase": return this.setPhase(a.name);
      case "task": return this.setTask(a);
      case "node": return this.addNode(a);
      case "flow": return this.setFlow(a);
      case "table": return this.setTable(a);
      case "class": return this.setClass(a);
      case "part": return this.setPart(a);
      case "edge": return this.addEdge(a);
      case "status": return this.setStatus(a.id, a.v);
      case "rename": return this.rename(a.id, a.name);
      case "note": return this.addNote(a.text);
      case "remove": return this.remove(a.id);
      case "unlink": return this.unlink(a.from, a.to);
      case "adopt": return this.adopt(a);
      case "adopt-edge": return this.adoptEdge(a);
      case "adopt-note": return this.adoptNote(a.el);
      case "answer": return this.reply(a.el, a.text);
      case "request":
        this.model.request = a.kind === "info" ? "info" : "action";
        return [];
      default:
        console.warn("unknown board op", a);
        return [];
    }
  }

  setTitle(name, goal) {
    if (goal) this.model.goal = goal;
    if (name) this.model.project = name;
    return name || goal ? ["title"] : [];
  }

  setPhase(key) {
    if (key !== "complete" && !PHASES.some((p) => p.key === key)) return [];
    this.model.phase = key;
    this.reviewing = false;
    this.onPhase?.(key);
    return [`phase:${key}`];
  }

  // The plan waits for your approval.
  setReviewTag(on) {
    if (this.model.phase) this.reviewing = on;
  }

  setTask({ id, phase, text, status }) {
    const m = this.model;
    let t = m.tasks[id];
    if (!t) {
      if (!id || !text) return []; // an update to a task that was never created
      const valid = (k) => PHASES.some((p) => p.key === k);
      const ph = valid(phase) ? phase : valid(m.phase) ? m.phase : m.phase === "complete" ? "deployment" : "planning";
      m.slots[ph] = m.slots[ph] ?? 0;
      t = m.tasks[id] = { id, phase: ph, text, status: TASKS.includes(status) ? status : "todo", slot: m.slots[ph]++ };
    } else {
      if (text) t.text = text;
      if (TASKS.includes(status)) t.status = status;
    }
    return [`task:${id}`];
  }

  // The grid cell asked for if it's free, else the first free one (models do collide).
  freeCell(col, row) {
    const taken = new Set([...Object.values(this.model.nodes), ...this.edits].filter((n) => n.cell).map((n) => n.cell.join()));
    const clamp = (v) => Math.max(0, Math.min(2, Number.isFinite(+v) ? Math.round(+v) : 0));
    const want = [clamp(col), clamp(row)];
    if (!taken.has(want.join())) return want;
    for (let r = 0; ; r++) for (let c = 0; c < 3; c++) if (!taken.has(`${c},${r}`)) return [c, r];
  }

  addNode({ id, name, kind = "service", col = 0, row = 0, status, v, libs, api, paths, layer }) {
    if (!id) return [];
    const has = this.model.nodes[id];
    if (has) {
      // Repeating a node op fills in its details as the agent learns them.
      if (layer != null) has.layer = layer;
      if (libs != null) has.libs = list(libs);
      if (api != null) has.api = list(api);
      if (paths != null) has.paths = list(paths);
      if (paths != null) this.attributeChanges();
      return [`node:${id}`];
    }
    if (!name) return [];
    this.model.nodes[id] = {
      id, name: sentenceCase(name), kind: KINDS.includes(kind) ? kind : "service", status: [v, status].find((s) => STATUSES.includes(s)) ?? "planned",
      elId: `node-${id}`, cell: this.freeCell(col, row), libs: list(libs), api: list(api), paths: list(paths), layer: layer ?? null,
    };
    if (this.changes.length) this.attributeChanges();
    return [`node:${id}`];
  }

  setStatus(id, v) {
    const node = this.model.nodes[id];
    if (!node || !STATUSES.includes(v)) return [];
    node.status = v;
    return [`node:${id}`];
  }

  rename(id, name) {
    const node = this.model.nodes[id];
    if (!node || !name) return [];
    node.name = sentenceCase(name);
    return [`node:${id}`];
  }

  remove(id) {
    const m = this.model;
    if (!m.nodes[id]) return [];
    for (const [k, e] of Object.entries(m.edges)) if (e.from === id || e.to === id) delete m.edges[k];
    delete m.nodes[id];
    this.attributeChanges();
    return [];
  }

  addEdge({ from, to, style, via, api }) {
    const key = `${from}>${to}`, m = this.model, has = m.edges[key];
    if (has) {
      if (via) has.via = via;
      if (api) has.api = api;
      return [`edge:${key}`];
    }
    if (!m.nodes[from] || !m.nodes[to] || from === to) return [];
    const async = style === "async" || (!style && /queue|event|pub.?sub|stream|webhook|job/i.test(via ?? ""));
    m.edges[key] = { from, to, elId: `edge-${from}-${to}`, via: via ?? null, api: api ?? null, async };
    return [`edge:${key}`];
  }

  unlink(from, to) {
    delete this.model.edges[`${from}>${to}`];
    return [];
  }

  // A flow: the steps a request takes through the parts, in order. The board draws it as a route.
  setFlow({ id, name, steps }) {
    if (!id) return [];
    const flows = this.model.flows, prev = flows[id];
    const parsed = steps != null ? parseSteps(steps) : prev?.steps ?? [];
    if (!prev && !parsed.length) return [];
    flows[id] = { id, n: prev?.n ?? Object.keys(flows).length + 1, name: sentenceCase(name ?? prev?.name ?? id), steps: parsed };
    return [`flow:${id}`];
  }

  setTable({ id, name, of, columns }) {
    const key = id || name;
    if (!key) return [];
    const prev = this.model.tables[key];
    const t = (this.model.tables[key] = { id: key, name: name ?? prev?.name ?? key, of: of ?? prev?.of ?? null, columns: columns != null ? parseColumns(columns) : prev?.columns ?? [] });
    return [`table:${key}`, ...(t.of ? [`node:${t.of}`] : [])];
  }

  setClass(a) {
    if (!a.id) return [];
    const c = (this.model.classes[a.id] = mergeClass(this.model.classes[a.id], a));
    return c.of ? [`node:${c.of}`] : [];
  }

  setPart({ id, of, name, kind, layer, links }) {
    if (!id) return [];
    const parts = this.model.parts, prev = parts[id];
    if (!prev && (!of || !name)) return [];
    parts[id] = {
      id, n: prev?.n ?? Object.keys(parts).length + 1, of: of ?? prev.of, name: name ?? prev.name,
      kind: kind ?? prev?.kind ?? "", layer: layer ?? prev?.layer ?? null, links: links != null ? parseLinks(links) : prev?.links ?? [],
    };
    return [`part:${id}`, `node:${parts[id].of}`];
  }

  // { id, title, chose, over[], why, affects[], evidence[], builds_on[], state, verify, proof, proof_by, cause, needs }
  // needs: why the agent wants you to weigh in on this one before it builds (empty: approving covers it).
  setDecision({ id, title, chose, over, why, affects, evidence, builds_on, state, verify, proof, proof_by, cause, cause_text, needs }) {
    if (!id) return [];
    const m = this.model, prev = m.decisions[id];
    if (!prev && !title && !chose) return [];
    const inPlanning = !m.phase || m.phase === "planning";
    const changed = prev && chose && chose !== prev.chose;
    if (changed && !cause && prev.proof === "fail") [cause, cause_text] = ["test", prev.proof_by ?? ""];
    const result = PROOF[proof] ? proof : null;
    m.decisions[id] = {
      id,
      // A changed choice keeps what it replaced.
      was: changed ? [...prev.was, prev.chose] : prev?.was ?? [],
      n: prev?.n ?? Object.keys(m.decisions).length + 1,
      title: title ?? prev?.title ?? id,
      chose: chose ?? prev?.chose ?? "",
      over: over != null ? list(over) : prev?.over ?? [],
      why: why ?? prev?.why ?? "",
      affects: affects != null ? list(affects) : prev?.affects ?? [],
      evidence: evidence != null ? list(evidence) : prev?.evidence ?? [],
      builds_on: builds_on != null ? list(builds_on) : prev?.builds_on ?? [],
      state: DECISION[state] ? state : changed ? "changed" : prev?.state ?? (inPlanning ? "proposed" : "accepted"),
      verify: verify ?? prev?.verify ?? "",
      proof: result ?? (changed ? null : prev?.proof ?? null), // a new choice hasn't been checked yet
      proof_by: proof_by ?? (changed && !result ? null : prev?.proof_by ?? null),
      cause: cause ? { who: cause, text: cause_text ?? "" } : prev?.cause ?? null,
      needs: needs ?? (changed ? "" : prev?.needs ?? ""),
      seen: prev?.seen ?? false,
    };
    return [`decision:${id}`];
  }

  // kind "question" | "assumption"; state open, then answered, or confirmed / corrected.
  setQuestion({ op, id, text, options, about, state, answer }) {
    if (!id) return [];
    const qs = this.model.questions, prev = qs[id];
    if (!prev && !text) return [];
    const kind = prev?.kind ?? (op === "assumption" ? "assumption" : "question");
    qs[id] = {
      id, kind,
      n: prev?.n ?? Object.values(qs).filter((x) => x.kind === kind).length + 1,
      text: text ?? prev.text,
      options: options != null ? list(options) : prev?.options ?? [],
      about: about ?? prev?.about ?? null,
      state: QSTATES.includes(state) ? state : prev?.state ?? "open",
      answer: answer ?? prev?.answer ?? null,
      passed: prev?.passed ?? false,
    };
    return [`question:${id}`];
  }

  acceptDecisions() {
    for (const d of Object.values(this.model.decisions)) if (d.state === "proposed") d.state = "accepted";
    // A question you approved past isn't holding anything up any more; the review still lists it.
    for (const q of Object.values(this.model.questions)) if (q.kind === "question" && q.state === "open") q.passed = true;
  }

  addNote(text) {
    if (!text) return [];
    const n = this.model.notes.length;
    this.model.notes.push({ n, text });
    return [`note:${n}`];
  }

  // The agent takes up something you added.
  adopt({ el, id, name, kind }) {
    const mine = this.edits.find((e) => e.kind === "add" && e.elId === el);
    if (!name || !mine) return [];
    let nid = id || "item", k = 2;
    while (this.model.nodes[nid]) nid = `${id}-${k++}`;
    this.model.nodes[nid] = { id: nid, name: sentenceCase(name), kind: KINDS.includes(kind) ? kind : "service", status: "planned", elId: el, cell: mine.cell, libs: [], api: [], paths: [], layer: null };
    this.drop((e) => e === mine);
    return [`node:${nid}`];
  }
  adoptEdge({ el, from, to }) {
    this.drop((e) => e.kind === "link" && e.elId === el);
    return this.addEdge({ from, to });
  }
  adoptNote(el) {
    const mine = this.edits.find((e) => e.kind === "note" && e.elId === el);
    this.drop((e) => e === mine);
    return mine ? this.addNote(mine.text) : [];
  }
  reply(el, text) {
    const e = this.stickers.get(el) ?? this.edits.find((x) => x.elId === el);
    if (!e || !text) return [];
    const lid = targetOf(e);
    this.replies.set(lid, { sticker: e.sticker, text });
    e.answered = true;
    return [lid];
  }

  // ---- the repo's changes, by the part that owns them ----
  setChanges(files) {
    this.changes = files ?? [];
    this.attributeChanges();
  }
  // Longest declared path wins, as on the server.
  ownerOf(file) {
    let best = null, len = -1;
    for (const n of Object.values(this.model.nodes))
      for (const p of n.paths ?? []) {
        const prefix = p.replace(/^\.\//, "").replace(/\/+$/, "");
        if ((file === prefix || file.startsWith(`${prefix}/`)) && prefix.length > len) [best, len] = [n.id, prefix.length];
      }
    return best;
  }
  attributeChanges() {
    const per = {};
    this.model.unowned = [];
    for (const f of this.changes) {
      const owner = this.ownerOf(f.path);
      if (!owner) {
        this.model.unowned.push(f);
        continue;
      }
      const d = (per[owner] ??= { add: 0, del: 0, files: [] });
      d.add += f.add;
      d.del += f.del;
      d.files.push(f.path);
    }
    for (const n of Object.values(this.model.nodes)) n.diff = per[n.id] ?? null;
  }

  // ---- your changes ----
  // Each is one of the edits the agent understands; undo() takes the last one back.
  edit(e) {
    const same = (x) => !x.sent && x.kind === e.kind && ((e.decision && x.decision === e.decision && x.sticker === e.sticker) || (e.question && x.question === e.question) || (e.node && x.node === e.node && x.sticker === e.sticker));
    this.drop(same);
    this.edits.push(e);
    this.onChange?.();
    return e;
  }
  drop(match) {
    this.edits = this.edits.filter((e) => !match(e));
  }
  undo() {
    const last = this.edits.findLast((e) => !e.sent);
    if (!last) return null;
    this.drop((e) => e === last);
    this.onChange?.();
    return last;
  }
  nextEl(kind) {
    return `${kind}-${++this.seq}`;
  }
  nameOf(id) {
    return this.edits.findLast((e) => e.kind === "rename" && e.node === id)?.to ?? this.model.nodes[id]?.name ?? this.edits.find((e) => e.kind === "add" && e.elId === id)?.name ?? id;
  }

  choose(id, to) {
    const d = this.model.decisions[id];
    if (!d || !to) return null;
    this.drop((e) => !e.sent && e.kind === "reject" && e.decision === id);
    if (to === d.chose) {
      this.drop((e) => !e.sent && e.kind === "choose" && e.decision === id);
      d.seen = true; // you looked and kept the agent's pick
      this.onChange?.();
      return null;
    }
    return this.edit({ key: `choose:${id}:${to}`, kind: "choose", decision: id, label: `D${d.n}`, title: d.title, from: d.chose, to });
  }
  reject(id) {
    const d = this.model.decisions[id];
    return d && this.edit({ key: `reject:${id}`, kind: "reject", decision: id, label: `D${d.n}`, title: d.title, chose: d.chose });
  }
  answer(id, text) {
    const q = this.model.questions[id];
    if (!q || !text) return null;
    return this.edit({ key: `answer:${id}:${text}`, kind: "answer", question: id, label: `${q.kind === "question" ? "Q" : "A"}${q.n}`, title: q.text, text });
  }
  renamePart(id, to) {
    const n = this.model.nodes[id];
    if (!n || !to?.trim() || to.trim() === n.name) return null;
    return this.edit({ key: `rename:${id}:${to.trim()}`, kind: "rename", node: id, from: n.name, to: to.trim() });
  }
  removePart(id) {
    const n = this.model.nodes[id];
    if (!n) {
      this.drop((e) => e.elId === id || e.from === id || e.to === id); // one you added yourself
      this.onChange?.();
      return null;
    }
    return this.edit({ key: `remove:${id}`, kind: "remove", node: id, name: n.name });
  }
  addPart(name) {
    if (!name?.trim()) return null;
    const elId = this.nextEl("new");
    return this.edit({ key: `add:${elId}:${name.trim()}`, kind: "add", elId, name: name.trim(), cell: this.freeCell(0, 0) });
  }
  connect(from, to) {
    if (from === to || this.model.edges[`${from}>${to}`] || !this.model.nodes[from] || !this.model.nodes[to]) return null;
    const elId = this.nextEl("link");
    return this.edit({ key: `link:${elId}`, kind: "link", elId, from, to, fromName: this.nameOf(from), toName: this.nameOf(to) });
  }
  disconnect(from, to) {
    if (!this.model.edges[`${from}>${to}`]) return null;
    return this.edit({ key: `unlink:${from}>${to}`, kind: "unlink", from, to, fromName: this.nameOf(from), toName: this.nameOf(to) });
  }
  // Ask why, Not needed, Keep this: on a part or a decision.
  mark(sticker, lid) {
    const [kind, id] = split(lid), elId = this.nextEl("mark");
    const n = this.model.nodes[id], d = this.model.decisions[id];
    if (kind === "node" && n) return this.edit({ key: `sticker:${elId}`, kind: "sticker", sticker, elId, node: id, name: n.name });
    if (kind === "decision" && d) return this.edit({ key: `sticker:${elId}`, kind: "sticker", sticker, elId, decision: id, label: `D${d.n}`, title: d.title, chose: d.chose });
    return null;
  }

  // What you've changed and not sent.
  diff() {
    const { nodes, decisions, questions, edges } = this.model;
    const holds = (e) =>
      (!e.node || nodes[e.node]) && (!e.decision || (decisions[e.decision] && decisions[e.decision].state !== "rejected")) && (!e.question || questions[e.question]) &&
      (e.kind !== "unlink" || edges[`${e.from}>${e.to}`]) && (e.kind !== "link" || (nodes[e.from] && nodes[e.to]));
    return this.edits.filter((e) => !e.sent && holds(e)).map(({ sent, cell, answered, ...e }) => e);
  }

  // Sent: they stay drawn as you left them until the agent has taken them up (settleStickers).
  markSent(sent) {
    const keys = new Set(sent.map((d) => d.key));
    for (const e of this.edits) {
      if (!keys.has(e.key)) continue;
      e.sent = true;
      if (e.kind === "answer") Object.assign(this.model.questions[e.question] ?? {}, { state: this.model.questions[e.question]?.kind === "assumption" ? "corrected" : "answered", answer: e.text });
      if (e.elId || e.kind !== "answer") this.stickers.set(e.elId ?? e.key, e);
      if (e.sticker === "keep") this.model.kept.push({ lid: targetOf(e), ...(e.node ? { node: e.node } : { decision: e.decision }) });
    }
  }
  unansweredStickers() {
    return [...this.stickers].filter(([, e]) => e.kind === "sticker" && !e.answered).map(([el]) => el);
  }
  // The turn that dealt with them is over: the board shows what the agent did with them.
  settleStickers(fallback) {
    if (fallback) for (const el of this.unansweredStickers()) this.reply(el, fallback);
    this.stickers.clear();
    this.drop((e) => e.sent);
  }

  // ---- what to draw: the model with your changes on top ----
  drawn() {
    const m = this.model, of = (kind, f) => this.edits.filter((e) => e.kind === kind).map(f);
    const gone = new Set(of("remove", (e) => e.node)), cut = new Set(of("unlink", (e) => `${e.from}>${e.to}`));
    const nodes = [
      ...Object.values(m.nodes).map((n) => ({ ...n, name: this.nameOf(n.id), removing: gone.has(n.id), edited: this.edits.some((e) => e.kind === "rename" && e.node === n.id) })),
      ...of("add", (e) => ({ id: e.elId, name: e.name, kind: "service", status: "planned", cell: e.cell, libs: [], api: [], paths: [], layer: null, added: true })),
    ];
    const edges = [
      ...Object.entries(m.edges).map(([key, e]) => ({ ...e, key, removing: cut.has(key) || gone.has(e.from) || gone.has(e.to) })),
      ...of("link", (e) => ({ key: `${e.from}>${e.to}`, from: e.from, to: e.to, added: true })),
    ].filter((e) => !e.removing);
    return { nodes, edges };
  }

  // A decision's choice as it stands: yours if you picked another, else the agent's.
  chosen(d) {
    return this.edits.findLast((e) => e.kind === "choose" && e.decision === d.id)?.to ?? d.chose;
  }
  answerTo(q) {
    return this.edits.findLast((e) => e.kind === "answer" && e.question === q.id)?.text ?? q.answer;
  }
  // The part a decision or question is shown on: a decision's first part, a question's decision's.
  homeOf(lid) {
    const { nodes, decisions, questions } = this.model, [kind, id] = split(lid);
    if (kind === "node") return nodes[id] || this.edits.some((e) => e.elId === id) ? id : null;
    if (kind === "decision") return this.homes()[id] ?? null;
    if (kind === "question") {
      const about = questions[id]?.about;
      if (!questions[id]) return null;
      if (nodes[about]) return about;
      return this.homeOf(`decision:${about}`) ?? Object.keys(nodes)[0] ?? null;
    }
    if (kind === "table") return this.model.tables[id]?.of ?? null;
    if (kind === "part") return this.model.parts[id]?.of ?? null;
    return null;
  }
  // Each decision sits on one of the parts it shapes: the one with the fewest already, so the
  // labels spread over the board instead of piling up on the busiest part.
  homes() {
    const { nodes, decisions } = this.model, out = {}, count = {};
    for (const d of Object.values(decisions).sort((a, b) => a.n - b.n)) {
      const on = d.affects.filter((a) => nodes[a]);
      const home = (on.length ? on : Object.keys(nodes)).reduce((best, a) => (best == null || (count[a] ?? 0) < (count[best] ?? 0) ? a : best), null);
      if (home) count[home] = (count[out[d.id] = home] ?? 0) + 1;
    }
    return out;
  }
  needsYou(lid) {
    const [kind, id] = split(lid);
    if (kind === "question") {
      const q = this.model.questions[id];
      return q?.kind === "question" && q.state === "open" && !q.passed && !this.edits.some((e) => e.kind === "answer" && e.question === id);
    }
    const d = this.model.decisions[id];
    return !!d?.needs && d.state === "proposed" && !d.seen && !this.edits.some((e) => ["choose", "reject"].includes(e.kind) && e.decision === id);
  }
  // Everything shown on each part, what needs you first: { [node id]: [lid] }, and "" for what has no part.
  pinned() {
    const out = {};
    const put = (lid) => (out[this.homeOf(lid) ?? ""] ??= []).push(lid);
    const qs = Object.values(this.model.questions).sort((a, b) => (a.kind === b.kind ? a.n - b.n : a.kind === "question" ? -1 : 1));
    for (const q of qs) if (q.kind === "question") put(`question:${q.id}`);
    for (const d of Object.values(this.model.decisions).sort((a, b) => a.n - b.n)) if (d.state !== "rejected") put(`decision:${d.id}`);
    for (const q of qs) if (q.kind === "assumption") put(`question:${q.id}`);
    for (const k in out) out[k].sort((a, b) => this.needsYou(b) - this.needsYou(a));
    return out;
  }
  todo() {
    return Object.values(this.pinned()).flat().filter((l) => this.needsYou(l));
  }

  // ---- what the session calls as the run goes ----
  redrawTimeline(events, { now } = {}) {
    this.tl = buildTimeline(events, this.model);
    this.tlNow = now ?? this.tl.end;
  }
  setHighlights(lids) {
    this.hl = lids;
  }

  // The board as the agent reads it (read_board).
  snapshot() {
    const m = this.model;
    const nodes = Object.values(m.nodes).map(({ id, name, kind, status, cell, libs, api }) => ({
      id, name, kind, status, ...(cell ? { col: cell[0], row: cell[1] } : {}), ...(libs?.length ? { libs } : {}), ...(api?.length ? { api } : {}),
    }));
    const taken = new Set(nodes.map((n) => `${n.col},${n.row}`));
    const free_cells = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (!taken.has(`${c},${r}`)) free_cells.push({ col: c, row: r });
    const some = (o) => Object.keys(o).length > 0;
    return {
      project: m.project || null,
      goal: m.goal || null,
      phase: m.phase,
      nodes,
      edges: Object.values(m.edges).map(({ from, to, via, api }) => ({ from, to, ...(via ? { via } : {}), ...(api ? { api } : {}) })),
      decisions: Object.values(m.decisions).map(({ id, title, chose, over, why, affects, state, verify, proof }) => ({ id, title, chose, over, why, affects, state, ...(verify ? { verify } : {}), ...(proof ? { proof } : {}) })),
      tasks: Object.values(m.tasks).map(({ id, phase, text, status }) => ({ id, phase, text, status })),
      ...(some(m.classes) ? { classes: Object.values(m.classes).map(({ id, of, name, kind, extends: ext, implements: impl, uses }) => ({ id, of, name, kind, ...(ext ? { extends: ext } : {}), ...(impl.length ? { implements: impl } : {}), ...(uses.length ? { uses } : {}) })) } : {}),
      ...(some(m.questions) ? { questions: Object.values(m.questions).map(({ id, kind, text, state, answer }) => ({ id, kind, text, state, ...(answer ? { answer } : {}) })) } : {}),
      free_cells,
      notes: m.notes.length,
      ...(m.kept.length ? { kept: m.kept.map(({ node, decision }) => (node ? { node } : { decision })) } : {}),
    };
  }
}

export const split = (lid) => {
  const i = String(lid ?? "").indexOf(":");
  return [lid.slice(0, i), lid.slice(i + 1)];
};
const targetOf = (e) => (e.node ? `node:${e.node}` : `decision:${e.decision}`);

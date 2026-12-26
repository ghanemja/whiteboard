// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Find's ranking, what a change could reach, and the run written up (PR summary, decision records).
import { test } from "node:test";
import assert from "node:assert/strict";
import { findItems, search } from "../src/engine/find.js";
import { impactOf } from "../src/engine/impact.js";
import { decisionRecords, prSummary } from "../src/engine/report.js";

const D = (n, o) => ({ id: `d${n}`, n, title: `T${n}`, chose: `C${n}`, over: [], affects: [], builds_on: [], evidence: [], state: "accepted", proof: null, ...o });
// web → api → vdb; api ⇢ worker (async) → vdb
const model = {
  project: "DocQA", goal: "Ask your PDFs.",
  nodes: {
    web: { id: "web", name: "Web client", kind: "client", libs: ["React 18"], paths: ["web/"] },
    api: { id: "api", name: "API server", kind: "service", libs: ["FastAPI"], paths: ["api/"], diff: { add: 5, del: 1, files: ["api/app.py"] } },
    worker: { id: "worker", name: "Ingest worker", kind: "service", libs: ["Celery"], paths: [] },
    vdb: { id: "vdb", name: "Vector index", kind: "data", libs: ["pgvector"], paths: [] },
  },
  edges: {
    "web>api": { from: "web", to: "api", via: "HTTP" },
    "api>vdb": { from: "api", to: "vdb", via: "SQL" },
    "api>worker": { from: "api", to: "worker", via: "queue", async: true },
    "worker>vdb": { from: "worker", to: "vdb", via: "SQL" },
  },
  decisions: {
    d1: D(1, { title: "Vector store", chose: "pgvector", over: ["Pinecone", "a | b"], affects: ["vdb"], why: "One database", proof: "pass", proof_by: "test_search" }),
    d2: D(2, { title: "Chunk size", affects: ["worker"], builds_on: ["d1"], verify: "45 of 50 right" }),
    d3: D(3, { title: "Old idea", affects: ["vdb"], state: "rejected" }),
  },
  flows: { ask: { id: "ask", name: "Ask a question", steps: [{ from: "web", to: "api", what: "POST /ask" }, { from: "api", to: "vdb" }] } },
  questions: { q1: { id: "q1", n: 1, kind: "question", text: "Largest PDF?", options: ["50 MB"], state: "open" } },
  tables: { t: { id: "t", name: "chunks", of: "vdb", columns: [{ name: "embedding" }] } },
};

test("a change reaches callers, and the readers of async messages, not what a part merely uses", () => {
  const v = impactOf(model, "node:vdb");
  assert.deepEqual(v.reach, [{ id: "api", depth: 1 }, { id: "worker", depth: 1 }, { id: "web", depth: 2 }]);
  assert.deepEqual(v.decisions, ["d1"]); // the rejected one isn't counted
  assert.deepEqual(v.flows, ["ask"]);
  assert.equal(v.edges.size, 4);
  // The API's reader (async) and its caller feel it; the index it queries doesn't.
  assert.deepEqual(impactOf(model, "node:api").reach.map((r) => r.id), ["web", "worker"]);
  assert.deepEqual(impactOf(model, "node:web").reach, []);
  assert.equal(impactOf(model, "node:gone"), null);
});

test("a decision reaches what's built on it, and loops end", () => {
  const d = impactOf(model, "decision:d1");
  assert.deepEqual(d.roots, ["vdb", "worker"]);
  assert.deepEqual(d.decisions, ["d2"]);
  assert.deepEqual(d.reach.map((r) => r.id), ["api", "web"]);
  const loop = { nodes: { a: { name: "A" }, b: { name: "B" } }, edges: { "a>b": { from: "a", to: "b" }, "b>a": { from: "b", to: "a" } }, decisions: { d1: D(1, { builds_on: ["d2"], affects: ["a"] }), d2: D(2, { builds_on: ["d1"] }) } };
  assert.deepEqual(impactOf(loop, "node:a").reach.map((r) => r.id), ["b"]);
  assert.deepEqual(impactOf(loop, "decision:d1").decisions, ["d2"]);
});

test("find: labels first, then details; every word has to match", () => {
  const items = findItems(model, { changes: [{ path: "api/app.py", add: 5, del: 1 }] });
  const labels = (q) => search(items, q).map((i) => i.label);
  assert.equal(labels("vector")[0], "Vector index"); // its start, before D1's middle
  assert.ok(labels("vector").includes("D1 Vector store"));
  assert.equal(labels("d2")[0], "D2 Chunk size");
  assert.equal(labels("pinecone")[0], "D1 Vector store"); // an option not taken
  assert.equal(labels("app.py")[0], "api/app.py");
  assert.equal(labels("embedding")[0], "chunks");
  assert.deepEqual(labels("vector zebra"), []);
  assert.equal(search(items, "", 2).length, 2);
});

test("the PR summary says what's proven, what isn't, and what to look at", () => {
  const md = prSummary({ model, changes: [{ path: "api/app.py", add: 5, del: 1 }, { path: "x.yml", add: 1, del: 0 }], lastTest: { ok: true, label: "pytest -q", pass: 9, fail: 0 }, review: [{ tone: "warn", text: "Unchecked", links: [{ label: "D2" }] }, { tone: "ok", text: "Fine", links: [] }] });
  assert.match(md, /\| D1 \| Vector store \| pgvector \| Pinecone, a \\\| b \| ✓ Proven: test_search \|/);
  assert.match(md, /\| D2 .*Not checked \|/);
  assert.doesNotMatch(md, /Old idea|Fine/);
  assert.match(md, /```mermaid\nflowchart LR/);
  assert.match(md, /2 files, \+6 −1, not committed yet/);
  assert.match(md, /Not on the board\*\*: `x\.yml`/);
  assert.match(md, /`pytest -q`: 9 passed\n/);
  assert.match(md, /- \[ \] Unchecked: D2/);
});

test("decision records keep the rejected ones, and an empty board still reads", () => {
  const md = decisionRecords(model, { date: "2026-12-25" });
  assert.match(md, /## 001\. Vector store[\s\S]*\*\*Status:\*\* Accepted[\s\S]*### Options not taken\n\n- Pinecone/);
  assert.match(md, /## 003\. Old idea\n\n- \*\*Status:\*\* Rejected/);
  assert.match(md, /45 of 50 right\. Not checked/);
  assert.match(decisionRecords({}), /No decisions/);
  assert.equal(prSummary({ model: {} }), "# Changes\n");
});

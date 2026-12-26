// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Board } from "../src/engine/board.js";
import { createStreamParser } from "../src/engine/parser.js";
import { BUILD_SCRIPT, PLAN_SCRIPT } from "../src/agent/script.js";
import { PICTURES, picture, pictureOf } from "../src/engine/pictures.js";
import { decisionRows, viewsOf } from "../src/files/diagrams.js";
import { fit, toSvg, wide, wrap } from "../src/files/shapes.js";
import { chipOf, score } from "../src/ui/show.js";

const demo = (build) => {
  const b = new Board(), p = createStreamParser({ onText() {}, onOp: (a) => ["tour", "ask", "run", "diff"].includes(a.op) || b.apply(a) });
  p.push(PLAN_SCRIPT);
  if (build) { b.acceptDecisions(); p.push(BUILD_SCRIPT); }
  return b;
};
const real = () => {
  const b = new Board(), events = readFileSync(new URL("../fixtures/recordings/6e0ae61d.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  for (const e of events) if (e.type === "op") b.apply(e.op);
  b.redrawTimeline(events);
  return b;
};
const seen = (page) => page.shapes.filter((s) => s.k === "text").map((s) => s.s);

test("the demo's plan gives every view it has the material for, each with well-formed shapes", () => {
  const b = demo(true), vs = viewsOf({ model: b.model, board: b });
  assert.deepEqual(vs.map((v) => v.key), ["Architecture", "System", "Components", "Data flow", "Database", "Sequence", "Activity", "Classes", "Decisions"]);
  assert.equal(vs.find((v) => v.key === "Sequence").pages.length, 2, "a page for each route");
  for (const v of vs)
    for (const p of v.pages) {
      assert.ok(!/NaN|undefined|Infinity/.test(toSvg(p)), `${v.key} has a broken number`);
      for (const s of p.shapes) if (s.k === "rect") assert.ok(s.x >= 0 && s.x + s.w <= p.w + 1 && s.y >= 0 && s.y + s.h <= p.h + 1, `${v.key}: a box runs off the page`);
    }
});

test("a real run: no empty views, and a timeline with its stages, tests and decisions", () => {
  const b = real(), vs = viewsOf({ model: b.model, tl: b.tl, board: b });
  assert.deepEqual(vs.map((v) => v.key), ["Architecture", "System", "Data flow", "Decisions", "Timeline"]);
  const words = seen(vs.at(-1).pages[0]);
  for (const w of ["Plan", "Build", "Tests", "You"]) assert.ok(words.includes(w), w);
});

test("each notation's key names what the diagram uses", () => {
  const vs = Object.fromEntries(viewsOf({ model: demo().model }).map((v) => [v.key, seen(v.pages[0])]));
  assert.ok(vs.System.includes("System boundary") && vs.System.includes("[Software system]"));
  assert.ok(vs.Database.includes("Exactly one") && vs.Database.includes("Zero or more"));
  assert.ok(vs["Data flow"].includes("DS1") && vs["Data flow"].includes("Process, numbered"));
  assert.ok(vs.Classes.includes("«interface»") && vs.Classes.includes("Implements"));
});

test("an empty board has no views", () => {
  assert.deepEqual(viewsOf({ model: new Board().model }), []);
});

test("the log shows your choice, and marks what's open", () => {
  const b = demo();
  b.choose("d3", "Pinecone");
  const rows = decisionRows(b.model, b);
  assert.equal(rows.find((r) => r.id === "D3").chose, "Pinecone");
  assert.ok(rows.find((r) => r.id === "Q1").need);
});

test("what doesn't fit is cut with a mark, never spilled", () => {
  assert.equal(fit("short", 200, 16), "short");
  const cut = fit("a very long name for one small box", 100, 16);
  assert.ok(cut.endsWith("…") && wide(cut, 16) <= 100);
  assert.equal(wrap("one two three four five six seven", 80, 16, 2).length, 2);
});

test("every part gets a picture: its own, or its kind's", () => {
  const is = (name, kind, libs = []) => pictureOf({ name, kind, libs });
  assert.deepEqual([is("Web client", "client"), is("API server", "service"), is("Vector index", "data", ["pgvector"]), is("Object storage", "data", ["Amazon S3"]), is("Claude API", "external"), is("Ingest worker", "service")], ["web", "api", "vectors", "files", "ai", "worker"]);
  assert.deepEqual([is("store.js", "data", ["Map"]), is("Thing", "service"), is("Zed", "external"), is("Reader", "user")], ["db", "module", "outside", "person"]);
  for (const k of PICTURES) assert.match(picture(k, 100, 80), /^<svg .*viewBox="[-\d. ]+"/);
});

test("approving past a question stops it asking, and the log says it wasn't answered", () => {
  const b = demo();
  b.acceptDecisions();
  assert.deepEqual(b.todo(), []);
  assert.equal(decisionRows(b.model, b).find((r) => r.id === "Q1").chose, "Not answered");
});

test("labels: needs you, your pick, a failed check with its score", () => {
  const b = demo(), pins = b.pinned(), n = (id) => b.drawn().nodes.find((x) => x.id === id);
  assert.deepEqual(chipOf(b, n("api"), pins.api), { mark: "Q1", text: "Needs you", tone: "need" });
  assert.ok(pins.llm.includes("decision:d4"), "decisions spread over the parts they shape");
  b.choose("d3", "Pinecone");
  assert.equal(chipOf(b, n("vdb"), pins.vdb).text, "Pinecone");
  b.apply({ op: "decision", id: "d2", proof: "fail", proof_by: "Eval: 41 of 50 answer pages found" });
  assert.deepEqual(score(b.model.decisions.d2), { got: 41, of: 50, need: 45 });
  assert.deepEqual(chipOf(b, n("worker"), pins.worker), { mark: "D2", text: "Failed, 41 of 50", tone: "bad" });
});

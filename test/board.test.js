// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Board } from "../src/engine/board.js";
import { createStreamParser } from "../src/engine/parser.js";
import { BUILD_SCRIPT, PLAN_SCRIPT } from "../src/agent/script.js";

export function play(board, script) {
  const p = createStreamParser({ onText() {}, onOp: (a) => ["tour", "ask", "run", "diff"].includes(a.op) || board.apply(a) });
  p.push(script);
  p.end();
  return board;
}
const demo = () => play(new Board(), PLAN_SCRIPT);

test("the demo's plan: parts, decisions, routes and what's inside", () => {
  const m = demo().model;
  assert.equal(Object.keys(m.nodes).length, 6);
  assert.equal(Object.keys(m.decisions).length, 4);
  assert.deepEqual(Object.values(m.flows).map((f) => f.name), ["Ask a question", "Upload a PDF"]);
  assert.ok(Object.keys(m.parts).length > 8 && Object.keys(m.tables).length === 2 && Object.keys(m.classes).length === 7);
  assert.equal(m.decisions.d1.state, "proposed");
});

test("the demo's build: D2 fails its check, changes because of it, then passes", () => {
  const b = demo();
  b.acceptDecisions();
  play(b, BUILD_SCRIPT);
  const d = b.model.decisions.d2;
  assert.equal(d.state, "changed");
  assert.equal(d.proof, "pass");
  assert.equal(d.cause.who, "test");
  assert.equal(d.was.length, 1);
  assert.equal(b.model.phase, "complete");
});

test("each saved real run draws without a warning", () => {
  const dir = new URL("../fixtures/recordings/", import.meta.url);
  const warn = console.warn;
  console.warn = (...a) => assert.fail(a.join(" "));
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".jsonl"))) {
    const b = new Board();
    for (const l of readFileSync(new URL(f, dir), "utf8").trim().split("\n")) {
      const e = JSON.parse(l);
      if (e.type === "op") b.apply(e.op);
    }
    assert.ok(b.drawn().nodes.length >= 4, f);
  }
  console.warn = warn;
});

test("your changes are held until sent, in the shapes the agent reads", () => {
  const b = demo();
  b.choose("d3", "Pinecone");
  b.renamePart("api", "Gateway");
  b.removePart("s3");
  b.connect("web", "vdb");
  b.disconnect("api", "llm");
  b.addPart("Sign in");
  b.answer("q1", "200 MB");
  const by = Object.fromEntries(b.diff().map((d) => [d.kind, d]));
  assert.deepEqual(Object.keys(by).sort(), ["add", "answer", "choose", "link", "remove", "rename", "unlink"]);
  assert.deepEqual([by.choose.label, by.choose.from, by.choose.to], ["D3", "pgvector inside the Postgres that already holds documents", "Pinecone"]);
  assert.deepEqual([by.rename.from, by.rename.to], ["API server", "Gateway"]);
  assert.deepEqual([by.link.fromName, by.link.toName], ["Web client", "Vector index"]);
  assert.equal(b.model.nodes.api.name, "API server", "the plan itself is the agent's");
  assert.equal(b.drawn().nodes.find((n) => n.id === "api").name, "Gateway");
  assert.ok(!b.drawn().edges.some((e) => e.key === "api>llm"));
});

test("undo takes the last change back; picking the agent's own choice clears yours", () => {
  const b = demo();
  b.choose("d3", "Pinecone");
  b.choose("d3", "Qdrant");
  assert.equal(b.diff().length, 1);
  b.renamePart("api", "Gateway");
  assert.equal(b.undo().kind, "rename");
  assert.equal(b.chosen(b.model.decisions.d3), "Qdrant");
  b.choose("d3", b.model.decisions.d3.chose);
  assert.equal(b.diff().length, 0);
  assert.equal(b.undo(), null);
});

test("sent changes stay as you left them until the agent has dealt with them", () => {
  const b = demo();
  b.renamePart("api", "Gateway");
  const add = b.addPart("Sign in");
  b.markSent(b.diff());
  assert.equal(b.diff().length, 0);
  assert.equal(b.drawn().nodes.length, 7);
  b.apply({ op: "rename", id: "api", name: "Gateway" });
  b.apply({ op: "adopt", el: add.elId, id: "auth", name: "Sign in", kind: "service" });
  assert.equal(b.drawn().nodes.length, 7);
  b.settleStickers("Done.");
  assert.equal(b.drawn().nodes.find((n) => n.id === "auth").name, "Sign in");
  assert.equal(b.edits.length, 0);
});

test("ask why gets its answer, or the start of the reply", () => {
  const b = demo();
  const why = b.mark("why", "decision:d1"), keep = b.mark("keep", "node:vdb");
  b.markSent(b.diff());
  assert.deepEqual(b.unansweredStickers(), [why.elId, keep.elId]);
  b.apply({ op: "answer", el: why.elId, text: "Big PDFs take minutes." });
  b.settleStickers("I'll leave it.");
  assert.equal(b.replies.get("decision:d1").text, "Big PDFs take minutes.");
  assert.equal(b.replies.get("node:vdb").text, "I'll leave it.");
  assert.deepEqual(b.snapshot().kept, [{ node: "vdb" }]);
});

test("what needs you: open questions, and decisions the agent wants you to weigh in on", () => {
  const b = demo();
  assert.deepEqual(b.todo(), ["question:q1"]);
  b.apply({ op: "decision", id: "d3", needs: "hard to change later" });
  assert.deepEqual(b.todo().sort(), ["decision:d3", "question:q1"]);
  b.answer("q1", "50 MB");
  b.choose("d3", b.model.decisions.d3.chose);
  assert.deepEqual(b.todo(), []);
});

test("a full 3 by 3 grid spills into further rows, never on top of a part", () => {
  const b = new Board();
  for (let i = 0; i < 14; i++) b.apply({ op: "node", id: `n${i}`, name: `Part ${i}`, col: 1, row: 1 });
  assert.equal(new Set(b.drawn().nodes.map((n) => n.cell.join())).size, 14);
});

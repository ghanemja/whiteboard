// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The UML view (src/engine/uml.js): class, component, sequence and activity diagrams from the
// board's model, the ones ticked stacked together, and each as Mermaid; the class op behind the
// class diagram, through the tool, the shorthand and the decision log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { classesOf, mergeClass, toClassMermaid } from "../src/engine/uml.js";
import { parseSteps } from "../src/engine/views.js";
import { parseLine } from "../server/shorthand.js";
import { Op } from "../server/board-tool.js";

const model = {
  nodes: {
    web: { id: "web", name: "Web client", kind: "client", cell: [0, 0], libs: ["React 18"], api: ["Chat view"] },
    api: { id: "api", name: "API server", kind: "service", cell: [1, 0], libs: ["FastAPI"], api: ["POST /ask", "POST /documents", "GET /health", "GET /docs"] },
    vdb: { id: "vdb", name: "Vector index", kind: "data", cell: [2, 0], api: [] },
  },
  edges: { "web>api": { from: "web", to: "api", via: "HTTP" }, "api>vdb": { from: "api", to: "vdb", via: "SQL" } },
  flows: { ask: { id: "ask", name: "Ask a question", steps: parseSteps(["web>api: POST /ask", "api>vdb: top 8 chunks", "api>web: answer"]) } },
  tables: {
    documents: { id: "documents", name: "documents", of: "vdb", columns: [{ name: "id", type: "uuid", pk: true }] },
    chunks: { id: "chunks", name: "chunks", of: "vdb", columns: [{ name: "id", type: "uuid", pk: true }, { name: "document_id", type: "uuid", fk: { table: "documents", col: "id" } }] },
  },
  classes: {},
};
const withClasses = () => {
  const classes = {};
  for (const op of [
    { id: "svc", of: "api", name: "AnswerService", methods: ["answer(q: str): Answer"], uses: ["ret", "ans"] },
    { id: "ret", of: "api", name: "Retriever", attrs: "k: int; db: Session", methods: "search(q: str): list[Chunk]" },
    { id: "ans", of: "api", name: "Answer", attrs: ["text: str"] },
    { id: "emb", of: "api", name: "Embedder", kind: "interface", methods: ["embed(texts): list[Vector]"] },
    { id: "voy", of: "api", name: "VoyageEmbedder", implements: "emb", extends: "base" },
    { id: "base", of: "api", name: "BaseEmbedder", kind: "abstract" },
  ])
    classes[op.id] = mergeClass(classes[op.id], op);
  return { ...model, classes };
};
const ids = (sk) => sk.map((e) => e.id);

test("a class op merges onto what the board had, lists from arrays or from the demo's strings", () => {
  const a = mergeClass(undefined, { id: "ret", of: "api", name: "Retriever", attrs: "k: int; db: Session", uses: "chunk, embedder" });
  assert.deepEqual(a.attrs, ["k: int", "db: Session"]);
  assert.deepEqual(a.uses, ["chunk", "embedder"]);
  assert.equal(a.kind, "class");
  const b = mergeClass(a, { id: "ret", methods: ["search(q: str): list[Chunk]"] });
  assert.deepEqual(b.attrs, a.attrs, "what it didn't send stays");
  assert.deepEqual(b.methods, ["search(q: str): list[Chunk]"]);
  assert.equal(b.name, "Retriever");
});






test("the class op: in the tool's schema, as a shorthand line, and in the decision log", async () => {
  assert.ok(Op.safeParse({ op: "class", id: "ret", of: "api", name: "Retriever", attrs: ["k: int"], methods: ["search(q): list"], implements: ["emb"], uses: "chunk", extends: "base" }).success);
  assert.deepEqual(parseLine('class ret of=api name=Retriever attrs="k: int|db: Session" methods="search(q: str): list[Chunk]" uses=chunk|emb'), {
    op: "class", id: "ret", of: "api", name: "Retriever", attrs: ["k: int", "db: Session"], methods: ["search(q: str): list[Chunk]"], uses: ["chunk", "emb"],
  });
  process.chdir(mkdtempSync(path.join(os.tmpdir(), "wb-uml-"))); // the run's recording goes here
  const { Run } = await import("../server/runs.js");
  const run = new Run({ repo: process.cwd(), brief: "x" });
  run.emitOps([{ op: "node", id: "api", name: "API server", kind: "service" }, { op: "class", id: "ret", of: "api", name: "Retriever", methods: ["search(q)"] }]);
  assert.match(run.planMarkdown(), /Classes \(UML\):\n\n```mermaid\nclassDiagram\n {2}class Retriever \{\n {4}search\(q\)/);
  run.stop();
});

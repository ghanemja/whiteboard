// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The board's views (src/engine/views.js): C4 labels, layers and what's inside them, flows, names, and the Mermaid exports (run with `npm test`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dfdIds, dfdRole, LAYER_COLOR, layerOf, parseColumns, parseLinks, parseSteps, partsOf, sentenceCase, tagCase, toDfdMermaid, toErMermaid, toMermaid, toSequence } from "../src/engine/views.js";
import { YOU } from "../src/engine/palette.js";

const model = {
  project: 'Link "shortener"',
  nodes: {
    user: { id: "user", name: "Reader", kind: "user", cell: [0, 0] },
    web: { id: "web", name: "Web client", kind: "client", libs: ["React 18", "Vite 6"], cell: [1, 0] },
    api: { id: "api", name: "API server", kind: "service", libs: ["Fastify 4.28"], api: ["POST /links", "GET /:code"], cell: [1, 1] },
    db: { id: "db", name: "Store", kind: "data", libs: ["SQLite 3"], cell: [2, 1] },
    "q-1": { id: "q-1", name: "Jobs", kind: "queue", cell: [0, 2] },
    llm: { id: "llm", name: "Claude API", kind: "external", libs: ["anthropic SDK"], cell: [2, 0] },
  },
  edges: {
    "web>api": { from: "web", to: "api", via: "HTTP", api: "POST /links {url} → {code}" },
    "api>q-1": { from: "api", to: "q-1", via: "queue", async: true },
    "api>db": { from: "api", to: "db", via: "SQL", api: "SELECT url WHERE code <> ''" },
    "api>gone": { from: "api", to: "gone" },
  },
};


test("Mermaid: the system's boundary holds its containers; people and external systems sit outside", () => {
  const m = toMermaid(model);
  const lines = m.trim().split("\n");
  assert.equal(lines[0], "flowchart LR");
  const open = lines.findIndex((l) => l.startsWith("  subgraph system"));
  const close = lines.indexOf("  end");
  const inside = lines.slice(open + 1, close).join("\n");
  assert.match(inside, /n_web\["Web client<br\/>\[Container: React 18, Vite 6\]"\]/);
  assert.match(inside, /n_db\["Store<br\/>\[Database: SQLite 3\]"\]/);
  assert.ok(!inside.includes("n_llm") && !inside.includes("n_user"));
  assert.ok(lines.indexOf('  n_user["Reader<br/>[Person]"]') < open);
  assert.ok(lines.indexOf('  n_llm["Claude API<br/>[External system]"]') > close);
  // The boxes follow the board's grid: rows, then columns.
  assert.ok(inside.indexOf("n_web") < inside.indexOf("n_api") && inside.indexOf("n_api") < inside.indexOf("n_db"));
});

test("Mermaid: links carry protocol and API, async ones dashed, and nothing breaks the syntax", () => {
  const m = toMermaid(model);
  assert.match(m, /n_web -->\|"HTTP: POST \/links \{url\} → \{code\}"\| n_api/);
  assert.match(m, /n_api -\.->\|"Queue"\| n_q_1/); // a protocol tag in sentence case too
  assert.match(m, /SELECT url WHERE code #lt;#gt; ''/); // < and > as entities; quotes swapped
  assert.match(m, /subgraph system\["Link 'shortener'"\]/);
  assert.ok(!m.includes("gone")); // a link to a component that's gone is left out
  assert.match(m, /class n_llm external/);
});

test("Mermaid exports carry the board's layer colors: one class per layer, people in pink", () => {
  const classes = (m) => Object.fromEntries([...m.matchAll(/^ {2}class (\S+) (\w+)$/gm)].map(([, ids, k]) => [k, ids.split(",")]));
  for (const m of [toMermaid(model), toDfdMermaid(model)]) {
    assert.deepEqual(classes(m), { frontend: ["n_web"], backend: ["n_api"], data: ["n_db", "n_q_1"], external: ["n_llm"], person: ["n_user"] });
    assert.ok(m.includes(`classDef frontend fill:${LAYER_COLOR.frontend.fill},stroke:${LAYER_COLOR.frontend.stroke},color:#1e1e1e`));
    assert.ok(m.includes(`classDef person fill:${YOU.fill},stroke:${YOU.stroke}`));
    assert.ok(!m.includes("#438dd5"), "not C4's usual blue");
  }
  // A layer's export colors only what it holds.
  assert.deepEqual(Object.keys(classes(toMermaid(model, { only: new Set(["api", "db"]) }))), ["backend", "data"]);
});

test("names in sentence case, except file names, code and one-word names", () => {
  assert.equal(sentenceCase("server tests"), "Server tests");
  assert.equal(sentenceCase("web client"), "Web client");
  assert.equal(sentenceCase("API server"), "API server");
  for (const keep of ["store.js", "src/api routes", "createStore", "pgvector index", "linkshort", "npm scripts"]) assert.equal(sentenceCase(keep), keep);
  assert.equal(tagCase("queue"), "Queue");
  assert.equal(tagCase("HTTP"), "HTTP");
  assert.equal(tagCase("gRPC"), "gRPC");
});

test("layers: the agent's, else the kind's; people belong to every view", () => {
  assert.equal(layerOf(model.nodes.web), "frontend");
  assert.equal(layerOf(model.nodes.api), "backend");
  assert.equal(layerOf(model.nodes.db), "data");
  assert.equal(layerOf(model.nodes["q-1"]), "data");
  assert.equal(layerOf(model.nodes.llm), "external");
  assert.equal(layerOf({ ...model.nodes.llm, layer: "ml" }), "ml");
  assert.equal(layerOf({ kind: "service", layer: "nonsense" }), "backend");
  assert.equal(layerOf(model.nodes.user), null);
  // A layer's Mermaid export holds only its components and the links between them.
  const m = toMermaid(model, { only: new Set(["api", "db"]) });
  assert.match(m, /n_api -->/);
  assert.ok(!m.includes("n_web") && !m.includes("n_llm"));
});

test("flow steps from the agent (strings or objects) and from demo tags", () => {
  const want = [
    { from: "web", to: "api", what: "POST /links" },
    { from: "api", to: "q-1", what: "" },
  ];
  assert.deepEqual(parseSteps(["web>api: POST /links", "api->q-1"]), want);
  assert.deepEqual(parseSteps("web>api: POST /links; api → q-1"), want);
  assert.deepEqual(parseSteps([{ from: "web", to: "api", label: "POST /links" }, { from: "api", to: "q-1" }]), want);
  assert.deepEqual(parseSteps("nonsense; api>api: itself"), []);
});

test("a flow as a numbered sequence diagram: replies dashed, async open-headed", () => {
  const flow = { name: "Shorten a link", steps: parseSteps("user>web: paste a URL; web>api: POST /links; api>q-1: enqueue; api>web: {code}") };
  const m = toSequence(model, flow);
  const lines = m.trim().split("\n");
  assert.deepEqual(lines.slice(0, 3), ["sequenceDiagram", "  title Shorten a link", "  autonumber"]);
  assert.ok(lines.includes("  actor n_user as Reader"));
  assert.ok(lines.includes("  participant n_api as API server"));
  assert.ok(lines.includes("  n_web->>n_api: POST /links"));
  assert.ok(lines.includes("  n_api-)n_q_1: enqueue"));
  assert.ok(lines.includes("  n_api-->>n_web: {code}"));
});

test("columns from the agent: types, primary keys, unique, and foreign keys written three ways", () => {
  const cols = parseColumns("id uuid pk; document_id uuid fk>documents.id; owner uuid references users(id); parent int -> nodes.id; email text unique; embedding vector(1024)");
  assert.deepEqual(cols.map((c) => [c.name, c.type, c.pk, c.unique, c.fk && `${c.fk.table}.${c.fk.col}`]), [
    ["id", "uuid", true, false, null],
    ["document_id", "uuid", false, false, "documents.id"],
    ["owner", "uuid", false, false, "users.id"],
    ["parent", "int", false, false, "nodes.id"],
    ["email", "text", false, true, null],
    ["embedding", "vector(1024)", false, false, null],
  ]);
  assert.deepEqual(parseColumns([{ name: "id", type: "uuid", pk: true }]), [{ name: "id", type: "uuid", pk: true, unique: false, fk: null }]);
});

test("the data model as a Mermaid ER diagram: keys marked, one-to-many for a foreign key, one-to-one when it's unique", () => {
  const m = toErMermaid({
    tables: {
      users: { name: "users", columns: parseColumns("id uuid pk; email text unique") },
      links: { name: "links", columns: parseColumns("code text pk; owner uuid fk>users.id") },
      profiles: { name: "profiles", columns: parseColumns("user_id uuid pk fk>users.id; bio text") },
    },
  });
  assert.match(m, /^erDiagram\n {2}users \{\n {4}uuid id PK\n {4}text email UK\n {2}\}/);
  assert.match(m, / {4}uuid owner FK/);
  assert.match(m, / {4}uuid user_id PK, FK/);
  assert.match(m, /users \|\|--o\{ links : "owner"/);
  assert.match(m, /users \|\|--o\| profiles : "user_id"/);
});

test("data flow: processes numbered, stores DS1…, entities outside the boundary, links labeled with their data", () => {
  assert.deepEqual(dfdIds(model), { web: "1", api: "2", db: "DS1", "q-1": "DS2" }); // grid order: rows, then columns
  assert.deepEqual(["web", "db", "q-1", "llm", "user"].map((id) => dfdRole(model.nodes[id])), ["process", "store", "store", "entity", "entity"]);
  const m = toDfdMermaid(model);
  assert.match(m, /n_api\("2 · API server"\)/);
  assert.match(m, /n_db\[\("DS1 · Store"\)\]/);
  assert.match(m, /n_web -->\|"POST \/links \{url\} → \{code\}"\| n_api/);
  assert.match(m, /n_api -\.->\|"Queue"\| n_q_1/); // no contract: its protocol
  const lines = m.split("\n");
  assert.ok(lines.indexOf('  n_llm["Claude API"]') > lines.indexOf("  end"));
});




// A small RAG app: the worker's chunk and embed steps are ML, though the worker is backend.
const rag = {
  nodes: {
    web: { id: "web", name: "Web client", kind: "client", cell: [0, 0], api: ["Chat view"] },
    api: { id: "api", name: "API server", kind: "service", cell: [1, 0], api: ["POST /ask", "GET /health"] },
    worker: { id: "worker", name: "Ingest worker", kind: "service", cell: [1, 1] },
    vdb: { id: "vdb", name: "Vector index", kind: "data", cell: [2, 1] },
    llm: { id: "llm", name: "Claude API", kind: "external", layer: "ml", cell: [2, 0] },
  },
  edges: {
    "web>api": { from: "web", to: "api", via: "HTTP", api: "POST /ask {question}" },
    "api>llm": { from: "api", to: "llm", via: "HTTPS" },
    "worker>vdb": { from: "worker", to: "vdb", via: "SQL" },
  },
  tables: { chunks: { id: "chunks", name: "chunks", of: "vdb", columns: parseColumns("id uuid pk; embedding vector(1024)") } },
  parts: {
    "worker.chunk": { id: "worker.chunk", n: 1, of: "worker", name: "Chunk", kind: "step", layer: "ml", links: parseLinks("worker.embed: chunks") },
    "worker.embed": { id: "worker.embed", n: 2, of: "worker", name: "Embed", kind: "model", layer: "ml", links: parseLinks("chunks: INSERT") },
    "worker.ingest": { id: "worker.ingest", n: 3, of: "worker", name: "ingest(id)", kind: "job", links: parseLinks("worker.chunk") },
  },
};

test("part links from the agent: \"target: what\" pairs, a bare target, or objects", () => {
  assert.deepEqual(parseLinks("api.ask: POST /ask; vdb ;web.viewer: open the page"), [
    { to: "api.ask", what: "POST /ask" },
    { to: "vdb", what: "" },
    { to: "web.viewer", what: "open the page" },
  ]);
  assert.deepEqual(parseLinks([{ to: "x", label: "y" }, { what: "no target" }]), [{ to: "x", what: "y" }]);
});

test("what a component holds: its tables, its parts, or else what it exposes", () => {
  assert.deepEqual(partsOf(rag, "vdb").map((p) => [p.id, p.kind]), [["chunks", "table"]]);
  assert.deepEqual(partsOf(rag, "worker").map((p) => p.id), ["worker.chunk", "worker.embed", "worker.ingest"]);
  assert.deepEqual(partsOf(rag, "api").map((p) => [p.name, p.kind, p.derived]), [["POST /ask", "route", true], ["GET /health", "route", true]]);
  assert.deepEqual(partsOf(rag, "web").map((p) => p.kind), ["view"]);
  assert.deepEqual(partsOf(rag, "nope"), []);
});




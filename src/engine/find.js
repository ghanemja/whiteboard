// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Find (⌘K): everything on the board, and everything you can do, in one list you type into.
// Pure: it builds the entries and ranks them; App says what choosing one does.
//
// findItems(model, { changes }) → [{ key, kind, glyph, label, sub, words, lid }]
//   lid: where it is, as a logical id (node:, decision:, question:, edge:, flow:, code:)
// search(items, query, limit) → the best matches, best first; every word typed has to match.

const text = (...xs) => xs.flat(2).filter(Boolean).join(" ");

export function findItems(model, { changes = [] } = {}) {
  const nodes = model.nodes ?? {};
  const name = (id) => nodes[id]?.name ?? id;
  const out = [];
  const add = (kind, glyph, lid, label, sub, words) => out.push({ key: `${kind}:${lid}`, kind, glyph, lid, label, sub, words: text(words) });

  for (const q of Object.values(model.questions ?? {}))
    add(q.kind === "question" ? "Question" : "Assumption", q.kind === "question" ? "?" : "≈", `question:${q.id}`, `${q.kind === "question" ? "Q" : "A"}${q.n} ${q.text}`, q.state === "open" ? "Open" : q.answer || q.state, q.options);
  for (const n of Object.values(nodes)) add("Part", "▢", `node:${n.id}`, n.name, text(n.libs?.slice(0, 3).join(", ")), [n.kind, n.libs, n.api, n.paths, n.status]);
  for (const d of Object.values(model.decisions ?? {}).sort((a, b) => a.n - b.n))
    add("Decision", "◇", `decision:${d.id}`, `D${d.n} ${d.title}`, d.chose, [d.over, d.why, d.evidence, d.verify, d.state, d.proof === "pass" ? "proven passed" : d.proof === "fail" ? "failed" : "unchecked"]);
  for (const [k, e] of Object.entries(model.edges ?? {})) add("Connection", "→", `edge:${k}`, `${name(e.from)} → ${name(e.to)}`, text(e.via, e.api), []);
  for (const f of Object.values(model.flows ?? {})) add("Flow", "⇢", `flow:${f.id}`, f.name, `${f.steps.length} steps`, f.steps.map((s) => s.what));
  for (const t of Object.values(model.tables ?? {})) if (nodes[t.of]) add("Table", "▤", `table:${t.id}`, t.name, `in ${name(t.of)}`, t.columns.map((c) => c.name));
  const owner = new Map(Object.values(nodes).flatMap((n) => (n.diff?.files ?? []).map((f) => [f, n.id])));
  for (const f of changes) add("Changed file", "±", `file:${f.path}`, f.path, `+${f.add} −${f.del}`, owner.has(f.path) ? name(owner.get(f.path)) : "not on board");
  return out;
}

// How well one typed word matches an entry: the start of its label beats the start of a word in
// it, which beats the middle of one; what's only in its details counts least. 0: no match.
function score(item, word) {
  const label = item.label.toLowerCase();
  if (label.startsWith(word)) return 100;
  const at = label.indexOf(word);
  if (at > 0) return /[^a-z0-9]/.test(label[at - 1]) ? 80 : 45;
  if ((item.kind ?? "").toLowerCase().startsWith(word)) return 40;
  const rest = `${item.sub ?? ""} ${item.words ?? ""}`.toLowerCase();
  const r = rest.indexOf(word);
  if (r === -1) return 0;
  return r === 0 || /[^a-z0-9]/.test(rest[r - 1]) ? 25 : 10;
}

export function search(items, query, limit = 9) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items.slice(0, limit);
  return items
    .map((item, i) => {
      const each = words.map((w) => score(item, w));
      return { item, i, s: each.includes(0) ? 0 : each.reduce((a, b) => a + b, 0) };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.item);
}

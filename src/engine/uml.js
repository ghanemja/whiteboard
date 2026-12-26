// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The code's classes, from the agent's class ops, and as a Mermaid class diagram. A board without
// any shows its tables as entities instead. Pure, like views.js.
const list = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/;|\n/)).map((s) => String(s).trim()).filter(Boolean);
// ---- class diagram ----
// A class op onto what the board had for that id: { id, of (its component), name, kind (class |
// interface | abstract | enum | module), attrs ["name: type"], methods ["name(args): type"],
// extends (a class id or name), implements, uses (ids or names) }. Lists come as arrays from the
// tool, or as one string from the demo's tags ("a; b").
const items = (v, sep = /;|\n/) => (v == null ? null : (Array.isArray(v) ? v : String(v).split(sep)).map((s) => String(s).trim()).filter(Boolean));
export function mergeClass(prev, { id, of, name, kind, attrs, methods, extends: ext, implements: impl, uses }) {
  return {
    id, of: of ?? prev?.of ?? null, name: name ?? prev?.name ?? id, kind: kind ?? prev?.kind ?? "class",
    attrs: items(attrs) ?? prev?.attrs ?? [], methods: items(methods) ?? prev?.methods ?? [],
    extends: ext ?? prev?.extends ?? null, implements: items(impl, /[;,\n]/) ?? prev?.implements ?? [], uses: items(uses, /[;,\n]/) ?? prev?.uses ?? [],
  };
}

// The classes the agent drew, or, without any, the data model's tables as entities.
export function classesOf(model) {
  const drawn = Object.values(model.classes ?? {});
  if (drawn.length) return { from: "classes", classes: drawn.map((c) => ({ ...c, attrs: list(c.attrs), methods: list(c.methods), implements: list(c.implements), uses: list(c.uses) })) };
  const tables = Object.values(model.tables ?? {});
  const byName = new Map(tables.map((t) => [t.name, t]));
  return {
    from: tables.length ? "tables" : "none",
    classes: tables.map((t) => ({
      id: `table:${t.id}`, of: t.of, name: t.name, kind: "entity",
      attrs: t.columns.map((c) => `${c.name}: ${c.type}${c.pk ? " {id}" : ""}`),
      methods: [], implements: [],
      uses: [...new Set(t.columns.map((c) => c.fk && byName.get(c.fk.table)).filter(Boolean).map((r) => `table:${r.id}`))],
    })),
  };
}

const STEREO = { interface: "«interface»", abstract: "«abstract»", enum: "«enumeration»", entity: "«entity»", module: "«module»" };

export function toClassMermaid(model) {
  const { classes } = classesOf(model);
  const word = (s) => String(s ?? "").replace(/[^\w]/g, "_").replace(/^[^A-Za-z_]/, "_$&") || "_";
  const nameOf = new Map(classes.map((c) => [c.id, word(c.name)]));
  const ref = (r) => nameOf.get(r) ?? (classes.some((c) => c.name === r) ? word(r) : null);
  const member = (s) => String(s).replace(/[{}"]/g, "").replace(/</g, "~").replace(/>/g, "~");
  const lines = ["classDiagram"];
  for (const c of classes) {
    lines.push(`  class ${word(c.name)} {`);
    if (STEREO[c.kind]) lines.push(`    <<${c.kind}>>`);
    for (const a of c.attrs) lines.push(`    ${member(a)}`);
    // Mermaid writes a method's return type after a space, not a colon: "answer(q) Answer".
    for (const m of c.methods) lines.push(`    ${member(m).replace(/\)\s*:\s*/, ") ")}`);
    lines.push("  }");
  }
  for (const c of classes) {
    const me = word(c.name);
    if (c.extends && ref(c.extends)) lines.push(`  ${ref(c.extends)} <|-- ${me}`);
    for (const r of c.implements) if (ref(r)) lines.push(`  ${ref(r)} <|.. ${me}`);
    for (const r of c.uses) if (ref(r)) lines.push(`  ${me} ${c.kind === "entity" ? "-->" : "..>"} ${ref(r)}`);
  }
  return `${lines.join("\n")}\n`;
}

// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// What a change could reach. Pick a part and it follows the links to everything that would feel
// a change to it; pick a decision and it does that for every part the decision shapes, and for
// the decisions built on it. Pure, so `node --test` can run it.
//
// Which way a change travels along a link: a caller depends on what it calls, so a change goes
// from the called part back to the caller. On an async link the reader depends on the messages,
// so it goes forward to the part that receives them.
//
// impactOf(model, "node:<id>" | "decision:<id>") → null | {
//   lid, title,
//   roots: [node id],        the part itself, or the parts the decision shapes
//   reach: [{ id, depth }],  the other parts it could reach, nearest first
//   decisions: [id],         decisions tied to it: about those roots, or built on the decision
//   flows: [id],             flows that pass through a root
//   nodes: Set, edges: Set,  what to keep lit on the board (roots, reach, the links between them)
// }

export function impactOf(model, lid) {
  const [kind, id] = String(lid ?? "").split(/:(.*)/s);
  const nodes = model.nodes ?? {}, edges = model.edges ?? {}, decisions = model.decisions ?? {};
  const live = Object.values(decisions).filter((d) => d.state !== "rejected");

  let title, roots, related;
  if (kind === "node" && nodes[id]) {
    title = nodes[id].name;
    roots = [id];
    related = live.filter((d) => d.affects?.includes(id));
  } else if (kind === "decision" && decisions[id]) {
    title = `D${decisions[id].n} ${decisions[id].title}`;
    // It, then every decision built on it, however far down the chain.
    const chain = [id];
    for (const at of chain) for (const d of live) if (d.builds_on?.includes(at) && !chain.includes(d.id)) chain.push(d.id);
    related = chain.slice(1).map((c) => decisions[c]);
    roots = [...new Set(chain.flatMap((c) => decisions[c].affects ?? []))].filter((n) => nodes[n]);
  } else return null;

  const depth = new Map(roots.map((r) => [r, 0]));
  const queue = [...roots];
  for (const at of queue)
    for (const e of Object.values(edges)) {
      const to = e.async ? (e.from === at ? e.to : null) : e.to === at ? e.from : null;
      if (!to || !nodes[to] || depth.has(to)) continue;
      depth.set(to, depth.get(at) + 1);
      queue.push(to);
    }

  const lit = new Set(depth.keys());
  return {
    lid,
    title,
    roots,
    reach: [...depth].filter(([, d]) => d > 0).map(([n, d]) => ({ id: n, depth: d })),
    decisions: related.sort((a, b) => a.n - b.n).map((d) => d.id),
    flows: Object.values(model.flows ?? {}).filter((f) => f.steps.some((s) => roots.includes(s.from) || roots.includes(s.to))).map((f) => f.id),
    nodes: lit,
    edges: new Set(Object.entries(edges).filter(([, e]) => lit.has(e.from) && lit.has(e.to)).map(([k]) => k)),
  };
}

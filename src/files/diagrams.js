// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Every view of a plan, in the standard notation for each, with a key that says what the shapes
// mean. Drawn from the board's model, so they always match it.
//
//   Architecture  the board, with pictures          System       C4 container diagram
//   Components    C4 component diagram               Data flow    Gane-Sarson
//   Database      entity relationships, crow's foot  Sequence     UML, one page per route
//   Activity      UML, one page per route            Classes      UML
//   Decisions     the log, seven to a page           Timeline     what happened, and when
//   Screens       screenshots you added
//
// viewsOf({ model, tl, screens, board }) → [{ key, about, pages: [{ title, w, h, shapes }], mermaid }]
import { arrange, route } from "../engine/layout.js";
import { pictureOf } from "../engine/pictures.js";
import { C4_TYPE, dataOf, dfdIds, dfdRole, partsOf, tagCase, toDfdMermaid, toErMermaid, toMermaid, toSequence } from "../engine/views.js";
import { classesOf, toClassMermaid } from "../engine/uml.js";
import { fmt, TL, timeToX } from "../engine/timeline.js";
import { BLUE, circle, CTRL, GREEN, HAIR, image, INK, line, MUT, NEED, PALE, pic, poly, RED, rect, text, WHITE, wide, wrap } from "./shapes.js";

const M = 24; // margin round a page
const OUTSIDE = ["user", "external"];
const nodesOf = (m) => Object.values(m.nodes), edgesOf = (m) => Object.values(m.edges).filter((e) => m.nodes[e.from] && m.nodes[e.to]);

// Boxes on a grid, each column as wide and each row as tall as it needs to be.
function grid(items, links, { gx = 190, gy = 110, x = M, y = M, cols = 4 } = {}) {
  const g = arrange(items, links, Math.min(cols, items.length), { compact: true }), W = Array(g.cols).fill(0), H = Array(g.rows).fill(0);
  for (const it of items) {
    const [c, r] = g.at.get(it.id);
    W[c] = Math.max(W[c], it.w);
    H[r] = Math.max(H[r], it.h);
  }
  const X = W.map((_, i) => x + W.slice(0, i).reduce((a, b) => a + b + gx, 0)), Y = H.map((_, i) => y + H.slice(0, i).reduce((a, b) => a + b + gy, 0));
  const boxes = items.map((it) => {
    const [c, r] = g.at.get(it.id);
    return { ...it, x: X[c] + (W[c] - it.w) / 2, y: Y[r] };
  });
  return { boxes, w: X.at(-1) + W.at(-1) - x, h: Y.at(-1) + H.at(-1) - y };
}

// Labels along lines: on the longest stretch with room, never over a box or another label.
function labels(lines, boxes, W, frames = [], size = 15) {
  const runs = lines.flatMap((l) => l.pts.slice(1).map(([x, y], i) => ({ l, x: Math.min(x, l.pts[i][0]) - 2, y: Math.min(y, l.pts[i][1]) - 2, w: Math.abs(x - l.pts[i][0]) + 4, h: Math.abs(y - l.pts[i][1]) + 4 })));
  for (const f of frames.filter((x) => x.k === "rect")) for (const x of [f.x, f.x + f.w]) runs.push({ x: x - 2, y: f.y, w: 4, h: f.h });
  const taken = [], out = [], hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const l of lines) {
    const words = (l.label ?? []).filter(Boolean);
    if (!words.length) continue;
    const h = words.length * (size + 5), spots = [];
    for (let i = 1; i < l.pts.length; i++) {
      const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i], flat = y0 === y1, len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        if (flat) for (const up of [true, false]) spots.push({ x, y: up ? y - h - 7 : y + 7, anchor: "middle", room: len - 26, score: len * (1 - Math.abs(t - 0.5)) + (up ? 5 : 0) });
        else for (const side of ["start", "end"]) spots.push({ x: x + (side === "start" ? 10 : -10), y: y - h / 2, anchor: side, room: 170, score: len * 0.7 * (1 - Math.abs(t - 0.5)) + (side === "start" ? 5 : 0) });
      }
    }
    let best = null;
    for (const s of spots.sort((a, b) => b.score - a.score)) {
      const full = Math.max(...words.map((w) => wide(w, size))), w = Math.min(full, Math.max(60, s.room));
      const box = { x: s.anchor === "middle" ? s.x - w / 2 : s.anchor === "start" ? s.x : s.x - w, y: s.y, w, h };
      if ([...boxes, ...taken].some((b) => hit(box, b))) continue;
      const cut = (w < full ? (full - w) / 4 + 10 : 0) + runs.filter((r) => hit(box, r)).length * 60 + (box.x < 8 || box.x + w > W - 8 || box.y < 6 ? 500 : 0);
      if (!best || cut < best.cut) best = { ...s, box, w, cut };
      if (!cut) break;
    }
    if (!best) continue;
    taken.push(best.box);
    words.forEach((t, i) => out.push(text(best.x, best.y + size + i * (size + 5) - 1, t, { size, color: MUT, anchor: best.anchor, halo: true, w: best.w + 2 })));
  }
  return out;
}

// The key: what each shape means. Every mark is the real shape, small.
function key(items, y, W) {
  const out = [];
  let x = M;
  for (const [kind, label] of items) {
    const need = 40 + wide(label, 15) + 26;
    if (x > M && x + need > W - M) { x = M; y += 30; }
    const m = {
      person: () => [rect(x + 5, y - 1, 16, 10, { rx: 5 }), circle(x + 13, y - 6, 5, { stroke: INK })],
      frame: () => [rect(x, y - 9, 26, 18, { rx: 3, stroke: MUT, dash: true })],
      square: () => [rect(x, y - 9, 26, 18, { rx: 0, stroke: INK })],
      round: () => [rect(x, y - 9, 26, 18, { rx: 6, fill: PALE, stroke: INK })],
      store: () => [line([[x + 26, y - 8], [x, y - 8], [x, y + 8], [x + 26, y + 8]])],
      call: () => [line([[x - 2, y], [x + 28, y]], { head: "solid" })],
      later: () => [line([[x - 2, y], [x + 28, y]], { head: "solid", dash: true })],
      route1: () => [line([[x - 2, y], [x + 28, y]], { head: "solid", color: BLUE, w: 4 })],
      route2: () => [line([[x - 2, y], [x + 28, y]], { head: "solid", color: GREEN, w: 6, two: true })],
      reply: () => [line([[x - 2, y], [x + 28, y]], { head: "open", dash: true })],
      points: () => [line([[x - 2, y], [x + 28, y]], { head: "open" })],
      busy: () => [rect(x + 8, y - 10, 10, 20, { rx: 0, stroke: INK })],
      one: () => foot([[x + 32, y], [x - 2, y]], "one"),
      many: () => foot([[x + 32, y], [x - 2, y]], "many"),
      is: () => triangle([[x - 2, y], [x + 28, y]]),
      does: () => triangle([[x - 2, y], [x + 28, y]], true),
      dot: () => [circle(x + 13, y, 7, { fill: NEED, stroke: INK })],
      yes: () => [circle(x + 13, y, 7, { fill: GREEN })],
      no: () => [rect(x + 6, y - 7, 14, 14, { rx: 0, fill: RED, stroke: null })],
      moved: () => [poly([[x + 13, y - 8], [x + 21, y], [x + 13, y + 8], [x + 5, y]], { fill: BLUE })],
      done: () => [circle(x + 13, y, 7, { fill: INK })],
      end: () => [circle(x + 13, y, 9, { stroke: INK }), circle(x + 13, y, 5, { fill: INK })],
      open: () => [circle(x + 13, y, 6, { stroke: INK })],
      words: () => [],
    }[kind];
    if (kind[0] === "#") out.push(rect(x, y - 9, 26, 18, { rx: 4, fill: kind }));
    else out.push(...m());
    if (kind === "words") x -= 36;
    out.push(text(x + 38, y + 5, label, { size: 15, color: MUT }));
    x += need;
  }
  return { shapes: out, y };
}
const page = (title, w, h, shapes, keys) => {
  const W = Math.max(w, 1000), dx = (W - w) / 2, k = keys?.length ? key(keys, h + 20, W) : null;
  return { title, w: Math.round(W), h: Math.round(k ? k.y + 24 : h), shapes: [...(dx ? shapes.map((s) => shift(s, dx)) : shapes), ...(k?.shapes ?? [])] };
};
const shift = (s, dx) => (s.pts ? { ...s, pts: s.pts.map(([x, y]) => [x + dx, y]) } : { ...s, x: s.x + dx });
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

// ---- the board, with pictures ----
function architecture(m) {
  const items = nodesOf(m).map((n) => ({ ...n, w: 260, h: 190 })), es = edgesOf(m), flows = Object.values(m.flows).sort((a, b) => a.n - b.n).slice(0, 2);
  const links = es.flatMap((e) => {
    const on = flows.filter((f) => f.steps.some((s) => (s.from === e.from && s.to === e.to) || (s.from === e.to && s.to === e.from)));
    return on.length ? on.map((f) => ({ ...e, route: f.n })) : [{ ...e, route: 0 }];
  });
  const g = grid(items, es, { gx: 170, gy: 120 }), ls = route(g.boxes, links, { gap: 20 });
  const shapes = [
    ...ls.map((l) => line(l.pts, { head: "solid", color: { 1: BLUE, 2: GREEN }[l.route] ?? CTRL, w: { 1: 5, 2: 7 }[l.route] ?? 2.5, two: l.route === 2, dash: l.async && !l.route, name: `${m.nodes[l.from].name} to ${m.nodes[l.to].name}` })),
    ...g.boxes.flatMap((b) => [
      rect(b.x, b.y, b.w, b.h, { name: b.name }), pic(pictureOf(b), b.x + 35, b.y + 14, 190, 112),
      text(b.x + 130, b.y + 152, b.name, { size: 21, bold: true, anchor: "middle", w: 236 }), text(b.x + 130, b.y + 176, b.libs?.[0] ?? "", { size: 17, color: MUT, anchor: "middle", w: 236 }),
    ]),
  ];
  const keys = [...flows.map((f) => [`route${f.n}`, f.name]), ...(links.some((l) => !l.route && !l.async) ? [["call", "Calls"]] : []), ...(links.some((l) => !l.route && l.async) ? [["later", "Sends, without waiting"]] : [])];
  return page("Architecture", g.w + 2 * M, g.h + 2 * M, shapes, keys);
}

// People on the left, the system inside its boundary, other systems on the right.
function zoned(m, make, { gx, gy, title }) {
  const all = nodesOf(m).map((n) => ({ ...n, ...make(n) })), es = edgesOf(m);
  const people = all.filter((n) => n.kind === "user"), others = all.filter((n) => n.kind === "external"), inside = all.filter((n) => !OUTSIDE.includes(n.kind));
  const pad = 34, left = people.length ? Math.max(...people.map((n) => n.w)) + 150 : 0, top = M;
  const g = inside.length ? grid(inside, es.filter((e) => inside.some((n) => n.id === e.from) && inside.some((n) => n.id === e.to)), { gx, gy, x: M + left + pad, y: top + pad, cols: 3 }) : { boxes: [], w: 0, h: 0 };
  const frame = { x: M + left, y: top, w: g.w + 2 * pad, h: g.h + 2 * pad + 22 };
  const column = (list, x) => {
    const tall = list.reduce((a, n) => a + n.h, 0) + (list.length - 1) * 60;
    // Each beside what it talks to most, then spread so none overlap.
    const want = list.map((n) => {
      const near = es.filter((e) => e.from === n.id || e.to === n.id).map((e) => g.boxes.find((b) => b.id === (e.from === n.id ? e.to : e.from))).filter(Boolean);
      return { n, y: near.length ? near[0].y + near[0].h / 2 - n.h / 2 : top + (frame.h - tall) / 2 };
    }).sort((a, b) => a.y - b.y);
    let y = top;
    return want.map(({ n, y: w }) => { const at = Math.max(y, w); y = at + n.h + 60; return { ...n, x, y: at }; });
  };
  const right = frame.x + frame.w + 150, boxes = [...column(people, M), ...g.boxes, ...column(others, right)];
  const w = (others.length ? right + Math.max(...others.map((n) => n.w)) : frame.x + frame.w) + M, h = Math.max(frame.y + frame.h, ...boxes.map((b) => b.y + b.h)) + M;
  return { boxes, frame: inside.length ? [rect(frame.x, frame.y, frame.w, frame.h, { stroke: MUT, dash: true, rx: 10, name: "System boundary" }), text(frame.x + 16, frame.y + frame.h - 12, title, { size: 16, bold: true, color: MUT })] : [], lines: (label) => route(boxes, es.map((e) => ({ ...e, label: label(e) })), { gap: 20, bounds: { x: 4, y: 4, w: w - 8, h: h - 8 } }), w, h, es };
}

function system(m, name) {
  const z = zoned(m, (n) => ({ w: 220, h: n.kind === "user" ? 96 : 104 }), { gx: 200, gy: 110, title: `${name} [Software system]` });
  const ls = z.lines((e) => [e.api, e.via && `[${tagCase(e.via)}]`]);
  const shapes = [...z.frame, ...ls.map((l) => line(l.pts, { head: "solid", dash: l.async, name: `${m.nodes[l.from].name} to ${m.nodes[l.to].name}` })), ...z.boxes.flatMap((b) => {
    const store = ["data", "queue"].includes(b.kind), out = b.kind === "external", you = b.kind === "user", c = store ? WHITE : INK;
    const type = you ? "Person" : out ? "Software system" : `Container${b.libs?.[0] ? `: ${b.libs[0]}` : ""}`;
    return [
      ...(you ? [circle(b.x + b.w / 2, b.y - 12, 20, { stroke: CTRL })] : []),
      rect(b.x, b.y, b.w, b.h, { fill: store ? INK : out ? HAIR : you ? WHITE : PALE, rx: you ? 30 : 10, name: b.name }),
      text(b.x + b.w / 2, b.y + 38, b.name, { size: 20, bold: true, color: c, anchor: "middle", w: b.w - 20 }), text(b.x + b.w / 2, b.y + 61, `[${type}]`, { size: 15, color: store ? WHITE : MUT, anchor: "middle", w: b.w - 16 }),
      ...(you ? [] : [text(b.x + b.w / 2, b.y + 83, b.api?.[0] ?? "", { size: 15, color: store ? WHITE : MUT, anchor: "middle", w: b.w - 20 })]),
    ];
  }), ...labels(ls, z.boxes, z.w, z.frame)];
  const has = (k) => z.boxes.some((b) => k.includes(b.kind));
  return page("System", z.w, z.h, shapes, [...(has(["user"]) ? [["person", "Person"]] : []), [PALE, "Container: app or service"], ...(has(["data", "queue"]) ? [[INK, "Container: data store"]] : []), ...(has(["external"]) ? [[HAIR, "Outside system"]] : []), ["frame", "System boundary"], ["call", "Uses"], ...(z.es.some((e) => e.async) ? [["later", "Uses, without waiting"]] : [])]);
}

function dataFlow(m, name) {
  const ids = dfdIds(m), z = zoned(m, (n) => (dfdRole(n) === "store" ? { w: 230, h: 64 } : dfdRole(n) === "process" ? { w: 210, h: 100 } : { w: 180, h: 84 }), { gx: 220, gy: 120, title: name });
  const ls = z.lines((e) => [dataOf(e)]);
  const shapes = [...z.frame, ...ls.map((l) => line(l.pts, { head: "solid", name: dataOf(l) })), ...z.boxes.flatMap((b) => {
    const { x, y, w, h } = b, role = dfdRole(b);
    if (role === "store") return [rect(x, y, w, h, { stroke: null, rx: 0, name: b.name }), line([[x + w, y], [x, y], [x, y + h], [x + w, y + h]]), line([[x + 56, y], [x + 56, y + h]]), text(x + 28, y + 38, ids[b.id], { size: 16, bold: true, anchor: "middle" }), text(x + 70, y + 39, b.name, { size: 19, bold: true, w: w - 76 })];
    if (role === "process") return [rect(x, y, w, h, { fill: PALE, stroke: INK, rx: 16, name: b.name }), line([[x, y + 34], [x + w, y + 34]]), text(x + w / 2, y + 24, ids[b.id], { size: 16, bold: true, anchor: "middle" }), text(x + w / 2, y + 73, b.name, { size: 19, bold: true, anchor: "middle", w: w - 20 })];
    return [rect(x, y, w, h, { stroke: INK, rx: 0, name: b.name }), text(x + w / 2, y + h / 2 + 7, b.name, { size: 19, bold: true, anchor: "middle", w: w - 16 })];
  }), ...labels(ls, z.boxes, z.w, z.frame)];
  return page("Data flow", z.w, z.h, shapes, [["square", "Outside person or system"], ["round", "Process, numbered"], ["store", "Data store (DS)"], ["call", "Data moving, labelled with what it is"]]);
}

// Each part opened up: what the agent says is in it.
function components(m) {
  const items = nodesOf(m).map((n) => ({ ...n, parts: partsOf(m, n.id).filter((p) => !p.derived) })).filter((n) => n.parts.length).map((n) => ({ ...n, w: 280, h: 50 + n.parts.length * 60 + 8 }));
  if (!items.length) return null;
  const home = new Map(items.flatMap((n) => n.parts.map((p) => [p.id, n.id]))), seen = new Map();
  for (const n of items) for (const p of n.parts) for (const l of p.links ?? []) {
    const to = home.get(l.to) ?? (items.some((x) => x.id === l.to) ? l.to : null);
    if (to && to !== n.id && !seen.has(`${n.id}>${to}`)) seen.set(`${n.id}>${to}`, { from: n.id, to, label: [l.what] });
  }
  const links = [...seen.values()], g = grid(items, links, { gx: 200, gy: 90 }), ls = route(g.boxes, links, { gap: 20 });
  const shapes = [...ls.map((l) => line(l.pts, { head: "solid", name: l.label[0] })), ...g.boxes.flatMap((b) => [
    rect(b.x, b.y, b.w, b.h, { stroke: MUT, dash: true, name: b.name }), text(b.x + 16, b.y + 31, b.name, { size: 18, bold: true, w: b.w - 32 }),
    ...b.parts.flatMap((p, i) => [rect(b.x + 14, b.y + 46 + i * 60, b.w - 28, 50, { fill: PALE, rx: 6, name: p.name }), text(b.x + 28, b.y + 67 + i * 60, p.name, { size: 16, bold: true, w: b.w - 56 }), text(b.x + 28, b.y + 87 + i * 60, `[Component: ${p.kind || "module"}]`, { size: 14, color: MUT, w: b.w - 56 })]),
  ]), ...labels(ls, g.boxes, g.w + 2 * M)];
  return page("Components", g.w + 2 * M, g.h + 2 * M, shapes, [["frame", "Container"], [PALE, "Component inside it"], ["call", "Uses"]]);
}

// Crow's foot marks where a line meets a table.
function foot(pts, kind) {
  const [[a, b], [x, y]] = pts.slice(-2), ux = Math.sign(a - x), uy = Math.sign(b - y); // away from the table
  const at = (d, s = 0) => [x + ux * d + uy * s, y + uy * d + ux * s];
  if (kind === "one") return [line(pts), line([at(10, -9), at(10, 9)]), line([at(17, -9), at(17, 9)])];
  return [line(pts), line([at(0, -9), at(15)]), line([at(0, 9), at(15)]), circle(...at(20), 5, { stroke: INK })];
}
function database(m) {
  const tables = Object.values(m.tables);
  if (!tables.length) return null;
  const byName = new Map(tables.map((t) => [t.name, t]));
  const items = tables.map((t) => ({ id: t.id, name: t.name, cols: t.columns, w: Math.max(280, Math.min(420, 100 + Math.max(...t.columns.map((c) => wide(c.name, 18) + wide(c.type, 16)), wide(t.name, 21)))), h: 50 + t.columns.length * 38 }));
  const links = tables.flatMap((t) => t.columns.filter((c) => c.fk && byName.has(c.fk.table) && byName.get(c.fk.table) !== t).map((c) => ({ from: byName.get(c.fk.table).id, to: t.id, unique: c.pk || c.unique })));
  const g = grid(items, links, { gx: 150, gy: 80 }), ls = route(g.boxes, links, { gap: 24 });
  const shapes = [...ls.flatMap((l) => [...foot([...l.pts].reverse(), "one"), ...foot(l.pts, l.unique ? "one" : "many").slice(1)]), ...g.boxes.flatMap((b) => [
    rect(b.x, b.y, b.w, b.h, { stroke: INK, rx: 0, name: b.name }), rect(b.x, b.y, b.w, 50, { fill: INK, stroke: INK, rx: 0 }), text(b.x + 18, b.y + 33, b.name, { size: 21, bold: true, color: WHITE, w: b.w - 36 }),
    ...b.cols.flatMap((c, i) => [...(i ? [line([[b.x + 1, b.y + 50 + i * 38], [b.x + b.w - 1, b.y + 50 + i * 38]], { color: HAIR, w: 1.5 })] : []), text(b.x + 18, b.y + 75 + i * 38, c.pk ? "PK" : c.fk ? "FK" : "", { size: 15, color: MUT }), text(b.x + 56, b.y + 76 + i * 38, c.name, { size: 18, bold: true, w: b.w - 80 }), text(b.x + b.w - 16, b.y + 76 + i * 38, c.type, { size: 16, color: MUT, anchor: "end", w: Math.max(40, b.w - 90 - wide(c.name, 18)) })]),
  ])];
  return page("Database", g.w + 2 * M, g.h + 2 * M, shapes, [["words", "PK: primary key"], ["words", "FK: foreign key, points to another table"], ["one", "Exactly one"], ["many", "Zero or more"]]);
}

function sequence(m, flow) {
  const ids = [...new Set(flow.steps.flatMap((s) => [s.from, s.to]))].filter((id) => m.nodes[id]), steps = flow.steps.filter((s) => m.nodes[s.from] && m.nodes[s.to]);
  if (ids.length < 2) return null;
  const gap = Math.max(250, Math.min(330, 1150 / ids.length)), x = (id) => M + gap / 2 + ids.indexOf(id) * gap, top = 60, y = (i) => top + 108 + i * 64, W = ids.length * gap + 2 * M, H = y(steps.length - 1) + 60;
  const title = `sd ${flow.name}`, tw = wide(title, 17) + 30;
  const kinds = steps.map((s) => (m.edges[`${s.from}>${s.to}`]?.async ? "later" : !m.edges[`${s.from}>${s.to}`] && m.edges[`${s.to}>${s.from}`] ? "reply" : "call"));
  const shapes = [
    rect(8, 8, W - 16, H - 8, { rx: 0, stroke: MUT, name: title }), line([[8, 42], [8 + tw, 42], [8 + tw, 42]], { color: MUT }), line([[8 + tw, 42], [8 + tw, 8]], { color: MUT }), text(20, 31, title, { size: 17, bold: true }),
    ...ids.flatMap((id) => {
      const mine = steps.map((s, i) => (s.from === id || s.to === id ? i : -1)).filter((i) => i >= 0);
      return [line([[x(id), top + 48], [x(id), H - 14]], { color: CTRL, dash: true }), rect(x(id) - 100, top, 200, 48, { fill: PALE, rx: 0, name: m.nodes[id].name }), text(x(id), top + 31, `:${m.nodes[id].name}`, { size: 18, bold: true, anchor: "middle", w: 184 }), rect(x(id) - 7, y(mine[0]) - 12, 14, y(mine.at(-1)) - y(mine[0]) + 26, { rx: 0, stroke: INK })];
    }),
    ...steps.flatMap((s, i) => {
      const a = x(s.from), b = x(s.to), d = Math.sign(b - a), room = Math.abs(b - a) - 40;
      const words = `${i + 1}: ${s.what || m.edges[`${s.from}>${s.to}`]?.api || "…"}`;
      return [line([[a + d * 7, y(i)], [b - d * 7, y(i)]], { head: kinds[i] === "call" ? "solid" : "open", dash: kinds[i] === "reply", color: kinds[i] === "reply" ? MUT : BLUE, w: 2.5, name: words }), text((a + b) / 2, y(i) - 10, words, { size: 16, bold: true, anchor: "middle", halo: true, w: room })];
    }),
  ];
  return page(flow.name, W, H, shapes, [["call", "Call, sender waits"], ...(kinds.includes("later") ? [["points", "Message, sender carries on"]] : []), ...(kinds.includes("reply") ? [["reply", "Reply"]] : []), ["busy", "Busy working"], ["words", "sd: sequence diagram"]]);
}

// The same route as actions: a lane for the part that does each one, from the start to the end.
function activity(m, flow) {
  const steps = flow.steps.filter((s) => m.nodes[s.from] && m.nodes[s.to]), ids = [...new Set(steps.flatMap((s) => [s.from, s.to]))];
  if (!steps.length || ids.length < 2) return null;
  const lane = Math.max(230, Math.min(330, 1150 / ids.length)), W = ids.length * lane + 2 * M, x = (id) => M + lane * (ids.indexOf(id) + 0.5), y = (i) => 150 + i * 92, H = y(steps.length) + 34, w = lane - 40;
  const spots = [{ x: x(steps[0].from), y: 88, h: 11 }, ...steps.map((s, i) => ({ x: x(s.from), y: y(i), h: 28 })), { x: x(steps.at(-1).from), y: y(steps.length), h: 13 }];
  const shapes = [
    ...ids.flatMap((id, i) => [rect(M + i * lane, 8, lane, H - 8, { rx: 0, stroke: CTRL, name: `Lane ${m.nodes[id].name}` }), rect(M + i * lane, 8, lane, 46, { rx: 0, fill: PALE, stroke: CTRL }), text(x(id), 38, m.nodes[id].name, { size: 18, bold: true, anchor: "middle", w: lane - 20 })]),
    ...spots.slice(1).map((b, i) => {
      const a = spots[i], mid = (a.y + a.h + b.y - b.h) / 2;
      return line(a.x === b.x ? [[a.x, a.y + a.h], [b.x, b.y - b.h]] : [[a.x, a.y + a.h], [a.x, mid], [b.x, mid], [b.x, b.y - b.h]], { head: "solid" });
    }),
    circle(spots[0].x, spots[0].y, 11, { fill: INK }),
    ...steps.flatMap((s, i) => {
      const words = wrap(s.what || `Call ${m.nodes[s.to].name}`, w - 24, 16);
      return [rect(x(s.from) - w / 2, y(i) - 28, w, 56, { rx: 16, fill: PALE, stroke: INK, name: words.join(" ") }), ...words.map((t, k) => text(x(s.from), y(i) + 6 + (k - (words.length - 1) / 2) * 20, t, { size: 16, bold: true, anchor: "middle" }))];
    }),
    circle(spots.at(-1).x, spots.at(-1).y, 13, { stroke: INK }), circle(spots.at(-1).x, spots.at(-1).y, 7, { fill: INK }),
  ];
  return page(flow.name, W, H, shapes, [["done", "Start"], ["round", "Action"], ["end", "End"], ["call", "Then"], ["words", "Each column does the actions in it"]]);
}

function triangle(pts, dash = false) {
  const h = headTri(pts);
  return [line([...pts.slice(0, -1), h.base], { dash }), poly(h.tri, { fill: WHITE, stroke: INK })];
}
const headTri = (pts) => {
  const [[a, b], [x, y]] = pts.slice(-2), ux = Math.sign(x - a), uy = Math.sign(y - b);
  return { base: [x - ux * 15, y - uy * 15], tri: [[x, y], [x - ux * 15 - uy * 9, y - uy * 15 - ux * 9], [x - ux * 15 + uy * 9, y - uy * 15 + ux * 9]] };
};
function classes(m) {
  const { classes: cs, from } = classesOf(m);
  if (from !== "classes") return null;
  const item = (c) => {
    const at = c.attrs.map((a) => (/^[-+#~]/.test(a) ? a : `- ${a}`)), op = c.methods.map((a) => (/^[-+#~]/.test(a) ? a : `+ ${a}`)), stereo = { interface: "«interface»", abstract: "«abstract»", enum: "«enumeration»", module: "«module»" }[c.kind];
    const w = Math.max(230, Math.min(380, 36 + Math.max(wide(c.name, 20) * 1.08, ...[...at, ...op].map((t) => wide(t, 16))))), head = stereo ? 58 : 42, h1 = 12 + at.length * 26, h2 = 12 + op.length * 26;
    return { ...c, at, op, stereo, head, h1, w, h: head + h1 + h2 };
  };
  const items = cs.map(item), find = (r) => items.find((c) => c.id === r || c.name === r)?.id;
  const links = items.flatMap((c) => [...(c.extends ? [{ to: find(c.extends), rel: "is" }] : []), ...c.implements.map((r) => ({ to: find(r), rel: "does" })), ...c.uses.map((r) => ({ to: find(r), rel: "uses" }))].filter((l) => l.to && l.to !== c.id).map((l) => ({ from: c.id, ...l })));
  const g = grid(items, links, { gx: 120, gy: 90 }), ls = route(g.boxes, links, { gap: 20 });
  const shapes = [...ls.flatMap((l) => (l.rel === "uses" ? [line(l.pts, { head: "open", dash: true, name: "uses" })] : triangle(l.pts, l.rel === "does"))), ...g.boxes.flatMap((b) => [
    rect(b.x, b.y, b.w, b.h, { stroke: INK, rx: 0, name: b.name }), rect(b.x, b.y, b.w, b.head, { fill: PALE, stroke: INK, rx: 0 }),
    ...(b.stereo ? [text(b.x + b.w / 2, b.y + 22, b.stereo, { size: 15, anchor: "middle" })] : []), text(b.x + b.w / 2, b.y + (b.stereo ? 45 : 28), b.name, { size: 20, bold: true, anchor: "middle", w: b.w - 16 }),
    line([[b.x, b.y + b.head + b.h1], [b.x + b.w, b.y + b.head + b.h1]]),
    ...b.at.map((t, i) => text(b.x + 14, b.y + b.head + 24 + i * 26, t, { size: 16, w: b.w - 24 })), ...b.op.map((t, i) => text(b.x + 14, b.y + b.head + b.h1 + 24 + i * 26, t, { size: 16, w: b.w - 24 })),
  ])];
  const has = (r) => links.some((l) => l.rel === r);
  return page("Classes", g.w + 2 * M, g.h + 2 * M, shapes, [...(has("is") ? [["is", "Is a kind of"]] : []), ...(has("does") ? [["does", "Implements"]] : []), ...(has("uses") ? [["reply", "Uses"]] : []), ["words", "- private"], ["words", "+ public"]]);
}

// ---- the decision log ----
export function decisionRows(m, board) {
  const qs = Object.values(m.questions).sort((a, b) => a.n - b.n), chosen = (d) => board?.chosen(d) ?? d.chose, answer = (q) => board?.answerTo(q) ?? q.answer;
  return [
    ...qs.filter((q) => q.kind === "question").map((q) => ({ id: `Q${q.n}`, need: q.state === "open" && !q.passed && !answer(q), what: q.text, chose: answer(q) ?? (q.passed ? "Not answered" : "Waiting for you"), state: answer(q) ? "Answered" : "Open", check: m.decisions[q.about] ? `Affects D${m.decisions[q.about].n}` : "" })),
    ...Object.values(m.decisions).sort((a, b) => a.n - b.n).map((d) => ({ id: `D${d.n}`, d, bad: d.proof === "fail", what: d.title, chose: chosen(d), state: cap(d.state), check: d.proof ? `${d.proof === "pass" ? "Passed" : "Failed"}: ${d.proof_by || d.verify}` : d.verify })),
    ...qs.filter((q) => q.kind === "assumption").map((q) => ({ id: `A${q.n}`, what: q.text, chose: q.answer ?? "Assumed", state: cap(q.state), check: "" })),
  ];
}
function decisions(m, board) {
  const rows = decisionRows(m, board), pages = [], W = 1200, X = [100, 420, 760, 890], per = 7, RH = 76;
  for (let i = 0; i < rows.length; i += per) {
    const some = rows.slice(i, i + per), shapes = ["Decision", "Choice", "Status", "Check"].map((t, j) => text(X[j], 44, t, { size: 18, color: MUT }));
    some.forEach((r, k) => {
      const y = 64 + k * RH, lines = (x, t, w, size, more) => wrap(t, w, size).map((l, i, a) => text(x, y + 44 + (i - (a.length - 1) / 2) * 23, l, { size, ...more }));
      shapes.push(line([[M, y], [W - M, y]], { color: k ? HAIR : INK }), circle(56, y + 38, 21, { fill: r.need ? NEED : r.bad ? RED : PALE, label: r.id, color: r.bad ? WHITE : INK }), ...lines(X[0], r.what, 296, 19, { bold: true }), ...lines(X[1], r.chose, 318, 18), text(X[2], y + 44, r.state, { size: 17, w: 120 }), ...lines(X[3], r.check, W - M - X[3], 16, { color: r.bad ? RED : MUT }));
    });
    pages.push({ title: rows.length > per ? `Decisions ${i + 1} to ${i + some.length}` : "Decisions", w: W, h: 64 + some.length * RH + 16, shapes });
  }
  return pages;
}

function timeline(m, tl) {
  if (!tl?.segments?.length || !tl.end) return null;
  const x1 = tl.segments.at(-1).x1, L = 250, k = Math.min(2, 900 / Math.max(60, x1 - TL.X0)), x = (t) => L + (timeToX(tl, t) - TL.X0) * k, W = L + (x1 - TL.X0) * k + 60, rowH = 46;
  const shapes = [], bottom = 70 + (3 + tl.lanes.length) * rowH + 10;
  let last = -99;
  for (const t of tl.ticks) if (x(t.t) - last > 70) { last = x(t.t); shapes.push(line([[last, 44], [last, bottom]], { color: HAIR }), text(last, 32, t.label, { size: 16, color: MUT, anchor: "middle" })); }
  const row = (i, name) => (shapes.push(text(M, 76 + i * rowH, name, { size: 17, bold: true, w: L - M - 20 })), 70 + i * rowH);
  let y = row(0, "Stage");
  for (const p of tl.phases) {
    const a = x(p.from), w = Math.max(6, x(p.to ?? tl.end) - a), name = { planning: "Plan", implementation: "Build", verification: "Verify", deployment: "Ship" }[p.key];
    shapes.push(rect(a, y - 15, w, 30, { fill: p.key === "planning" ? PALE : INK, stroke: WHITE, sw: 2, rx: 6, name }));
    if (w > wide(name, 16) + 16) shapes.push(text(a + 9, y + 6, name, { size: 16, bold: true, color: p.key === "planning" ? INK : WHITE }));
  }
  const dots = (list, name, i, draw, say) => {
    y = row(i, name);
    let end = -99;
    list.forEach((d, j) => {
      const at = x(d.t), words = say(d), next = list[j + 1] ? x(list[j + 1].t) - 14 : W + 200;
      shapes.push(draw(d, at, y));
      if (at + 14 > end && wide(words, 14) < next - at - 16) { shapes.push(text(at + 13, y + 5, words, { size: 14, color: MUT })); end = at + 16 + wide(words, 14); }
    });
  };
  dots(tl.you.filter((u) => u.kind !== "start"), "You", 1, (d, a, b) => circle(a, b, 8, { fill: NEED, stroke: INK }), (d) => cap(d.label));
  dots(tl.tests.filter((t) => t.ok != null), "Tests", 2, (d, a, b) => (d.ok ? circle(a, b, 8, { fill: GREEN }) : rect(a - 8, b - 8, 16, 16, { rx: 0, fill: RED, stroke: null })), (d) => (d.pass != null ? `${d.pass} of ${d.pass + d.fail}` : ""));
  tl.lanes.forEach((l, i) => {
    y = row(i + 3, `D${l.n} ${l.title}`);
    shapes.push(line([[x(l.marks[0]?.t ?? 0), y], [x(tl.end), y]], { color: CTRL }));
    for (const k of l.marks) {
      const a = x(k.t);
      shapes.push(k.kind === "proof" ? (k.proof === "pass" ? circle(a, y, 8, { fill: GREEN }) : rect(a - 8, y - 8, 16, 16, { rx: 0, fill: RED, stroke: null })) : k.kind === "changed" ? poly([[a, y - 9], [a + 9, y], [a, y + 9], [a - 9, y]], { fill: BLUE }) : circle(a, y, 7, { fill: k.kind === "proposed" ? WHITE : k.kind === "rejected" ? HAIR : INK, stroke: INK }));
    }
  });
  return page("Timeline", W, bottom, shapes, [["dot", "You"], ["open", "Proposed"], ["done", "Approved"], ["moved", "Changed"], ["yes", "Passed"], ["no", "Failed"]]);
}

function screensPages(list) {
  const pages = [];
  for (let i = 0; i < list.length; i += 3) {
    const some = list.slice(i, i + 3), w = some.length === 1 ? 800 : 372, h = some.length === 1 ? 500 : 250, x0 = (1200 - some.length * w - (some.length - 1) * 18) / 2;
    pages.push({ title: "Screens", w: 1200, h: h + 90, shapes: some.flatMap((s, j) => {
      const k = Math.min(w / s.w, h / s.h), iw = s.w * k, ih = s.h * k, x = x0 + j * (w + 18) + (w - iw) / 2;
      return [image(s.src, x, M, iw, ih, `Screenshot of ${s.name}`), rect(x, M, iw, ih, { fill: "none", rx: 0 }), text(x, M + ih + 34, s.name, { size: 20, bold: true, w })];
    }) });
  }
  return pages;
}

export function viewsOf({ model: m, tl = null, screens = [], board = null }) {
  const name = (m.project || "This plan").split("·")[0].trim(), out = [], flows = Object.values(m.flows).sort((a, b) => a.n - b.n);
  const add = (key, about, pages, mermaid = null) => {
    const list = [pages].flat().filter(Boolean);
    if (list.length) out.push({ key, about, pages: list, mermaid });
  };
  if (Object.keys(m.nodes).length) {
    add("Architecture", `${name} at a glance${flows.length ? ", with its main routes" : ""}`, architecture(m), () => toMermaid(m));
    add("Screens", "What people see", screensPages(screens));
    add("System", `C4 container diagram for ${name}`, system(m, name), () => toMermaid(m));
    add("Components", `C4 component diagram for ${name}`, components(m));
    add("Data flow", "Data flow diagram, Gane-Sarson notation", dataFlow(m, name), () => toDfdMermaid(m));
    add("Database", "Entity relationship diagram, crow’s foot notation", database(m), () => toErMermaid(m));
    add("Sequence", "UML sequence diagram, one for each route", flows.map((f) => sequence(m, f)), (i) => toSequence(m, flows[i] ?? flows[0]));
    add("Activity", "UML activity diagram, one for each route", flows.map((f) => activity(m, f)));
    add("Classes", "UML class diagram of the main code", classes(m), () => toClassMermaid(m));
  }
  if (Object.keys(m.decisions).length || Object.keys(m.questions).length) add("Decisions", "Every choice, and how each one is checked", decisions(m, board));
  add("Timeline", "What happened, and when", timeline(m, tl));
  return out;
}

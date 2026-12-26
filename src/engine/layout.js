// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Where things go, on the board and in every diagram: boxes on a grid, and straight, right-angled
// lines between them that go round the boxes, keep apart from each other and share no end point.
// Pure and repeatable: the same plan always draws the same way.
//
//   arrange(nodes, edges, maxCols) → { cols, rows, at: Map(id → [col, row]) }
//   route(boxes, links, opts)      → [{ …link, pts: [[x, y], …] }]

// The agent's own grid when the plan fits it (up to 3 by 3), without its empty rows and columns.
// A bigger plan gets a wider grid, with parts that talk to each other moved next to each other.
// compact: a grid with two or more empty cells is packed again (for a slide, where space is text size).
export function arrange(nodes, edges = [], maxCols = 3, { compact = false } = {}) {
  const n = nodes.length;
  if (!n) return { cols: 1, rows: 1, at: new Map() };
  const fits = n <= 9 && nodes.every((x) => x.cell && x.cell[1] < 3);
  const cells = nodes.map((x) => x.cell ?? [0, 0]);
  const xs = [...new Set(cells.map((c) => c[0]))].sort((a, b) => a - b), ys = [...new Set(cells.map((c) => c[1]))].sort((a, b) => a - b);
  const loose = compact && n > 4 && xs.length * ys.length - n >= 2;
  if (fits && !loose && xs.length <= maxCols) return { cols: xs.length, rows: ys.length, at: new Map(nodes.map((x) => [x.id, [xs.indexOf(x.cell[0]), ys.indexOf(x.cell[1])]])) };

  const cols = Math.min(maxCols, loose ? Math.max(3, Math.ceil(n / 2)) : n <= 9 ? 3 : n <= 16 ? 4 : n <= 30 ? 5 : 6), rows = Math.ceil(n / cols);
  const spots = Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols)]);
  const order = nodes.map((x, i) => [x, i]).sort(([a, i], [b, j]) => (a.cell?.[1] ?? 99) - (b.cell?.[1] ?? 99) || (a.cell?.[0] ?? 99) - (b.cell?.[0] ?? 99) || i - j).map(([x]) => x.id);
  const who = [...order, ...Array(spots.length - n).fill(null)];
  const links = {};
  for (const e of edges) {
    (links[e.from] ??= []).push(e.to);
    (links[e.to] ??= []).push(e.from);
  }
  const where = new Map(who.map((id, i) => [id, i]));
  const far = (i, j) => {
    const dx = Math.abs(spots[i][0] - spots[j][0]), dy = Math.abs(spots[i][1] - spots[j][1]);
    return dx + dy + (dx && dy ? 0.5 : 0) + Math.max(0, Math.max(dx, dy) - 1);
  };
  const cost = (id, i, other, j) => (links[id] ?? []).reduce((a, to) => (where.has(to) ? a + far(i, to === other ? j : where.get(to)) : a), 0);
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (let i = 0; i < who.length; i++)
      for (let j = i + 1; j < who.length; j++) {
        const a = who[i], b = who[j];
        const now = cost(a, i, b, j) + cost(b, j, a, i), then = cost(a, j, b, i) + cost(b, i, a, j);
        if (then < now - 1e-9) {
          [who[i], who[j]] = [b, a];
          if (a) where.set(a, j);
          if (b) where.set(b, i);
          moved = true;
        }
      }
    if (!moved) break;
  }
  return { cols, rows, at: new Map(who.map((id, i) => [id, spots[i]]).filter(([id]) => id)) };
}

// boxes: [{ id, x, y, w, h, top? }]; top is what sits on the box's top edge (a label), which lines
//   keep clear of: { w, h }, from the box's left.
// links: [{ from, to, sides? }]; sides limits which sides it may use ("lr" for left and right).
// opts: bounds { x, y, w, h }, gap between lines, pad round boxes, avoid: [{ x, y, w, h }].
export function route(boxes, links, { bounds, gap = 16, pad = 10, avoid = [] } = {}) {
  const box = new Map(boxes.map((b) => [b.id, b]));
  const B = bounds ?? { x: Math.min(...boxes.map((b) => b.x)) - 60, y: Math.min(...boxes.map((b) => b.y)) - 60, w: 0, h: 0 };
  if (!B.w) Object.assign(B, { w: Math.max(...boxes.map((b) => b.x + b.w)) + 60 - B.x, h: Math.max(...boxes.map((b) => b.y + b.h)) + 60 - B.y });
  const walls = [...boxes.flatMap((b) => [{ ...b, of: b.id }, ...(b.top ? [{ x: b.x, y: b.y - b.top.h, w: b.top.w, h: b.top.h, of: null }] : [])]), ...avoid];

  // The end points along each side, middle first.
  const spread = (len, step) => {
    const out = [0], max = len / 2 - 14;
    for (let d = step; d <= max; d += step) out.push(-d, d);
    return out;
  };
  const ports = new Map(boxes.map((b) => {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, out = [];
    for (const d of spread(b.h, Math.min(22, Math.max(14, b.h / 5)))) out.push({ side: "l", x: b.x, y: cy + d, dx: -1, dy: 0, off: Math.abs(d) }, { side: "r", x: b.x + b.w, y: cy + d, dx: 1, dy: 0, off: Math.abs(d) });
    for (const d of spread(b.w, 24)) {
      out.push({ side: "b", x: cx + d, y: b.y + b.h, dx: 0, dy: 1, off: Math.abs(d) });
      if (!b.top || cx + d > b.x + b.top.w + 8) out.push({ side: "t", x: cx + d, y: b.y, dx: 0, dy: -1, off: b.top ? 0 : Math.abs(d) });
    }
    for (const p of out) Object.assign(p, { x: Math.round(p.x), y: Math.round(p.y) });
    return [b.id, out];
  }));

  // The lines a path may follow: tracks through the space between boxes, and out of every end point.
  const tracks = (lo, hi, spans) => {
    const out = [], all = [...spans].sort((a, b) => a[0] - b[0]);
    let at = lo;
    const fill = (a, b) => {
      const room = b - a - 2 * pad;
      if (room < 4) return;
      const k = Math.min(7, Math.max(1, Math.floor(room / gap)));
      for (let i = 0; i < k; i++) out.push(Math.round(a + pad + (room / (k + 1)) * (i + 1)));
    };
    for (const [a, b] of all) {
      if (a > at) fill(at, a);
      at = Math.max(at, b);
    }
    if (hi > at) fill(at, hi);
    return out;
  };
  const uniq = (xs) => [...new Set(xs.map((v) => Math.round(v)))].sort((a, b) => a - b);
  const used = links.flatMap((l) => [l.from, l.to]);
  const P = [...ports].filter(([id]) => used.includes(id)).flatMap(([, p]) => p);
  const X = uniq([...tracks(B.x, B.x + B.w, walls.map((b) => [b.x, b.x + b.w])), ...P.filter((p) => p.dy).map((p) => p.x)]);
  const Y = uniq([...tracks(B.y, B.y + B.h, walls.map((b) => [b.y, b.y + b.h])), ...P.filter((p) => p.dx).map((p) => p.y)]);
  // Extra tracks past the boxes' edges, where uneven rows leave no clear band across the whole width.
  for (const b of boxes) {
    for (const v of [b.x - pad - 6, b.x + b.w + pad + 6]) if (v > B.x && v < B.x + B.w && !X.some((x) => Math.abs(x - v) < 6)) X.push(Math.round(v));
    for (const v of [b.y - (b.top?.h ?? 0) - pad - 6, b.y + b.h + pad + 6]) if (v > B.y && v < B.y + B.h && !Y.some((y) => Math.abs(y - v) < 6)) Y.push(Math.round(v));
  }
  X.sort((a, b) => a - b);
  Y.sort((a, b) => a - b);
  const NX = X.length, NY = Y.length;
  const hits = (x0, y0, x1, y1) => walls.some((b) => Math.max(x0, x1) > b.x - pad + 1 && Math.min(x0, x1) < b.x + b.w + pad - 1 && Math.max(y0, y1) > b.y - pad + 1 && Math.min(y0, y1) < b.y + b.h + pad - 1);
  const openH = new Uint8Array(NX * NY), openV = new Uint8Array(NX * NY); // to the next point right / down
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      if (i + 1 < NX && !hits(X[i], Y[j], X[i + 1], Y[j])) openH[j * NX + i] = 1;
      if (j + 1 < NY && !hits(X[i], Y[j], X[i], Y[j + 1])) openV[j * NX + i] = 1;
    }
  const laid = { h: [], v: [] }; // lines drawn so far: { at, a, b }
  const near = gap * 0.7;
  const crowd = (dir, at, a, b) => {
    let c = 0;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (const s of laid[dir]) if (Math.abs(s.at - at) < near && s.a < hi && s.b > lo) c += 60 + (Math.min(hi, s.b) - Math.max(lo, s.a)) * 6;
    for (const s of laid[dir === "h" ? "v" : "h"]) if (s.at > lo && s.at <= hi && s.a < at && s.b > at) c += 45;
    return c;
  };
  const taken = new Set();
  const span = (l) => {
    const a = box.get(l.from), b = box.get(l.to);
    return a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 0;
  };
  const out = links.map((l) => ({ ...l, pts: null }));
  const order = out.map((l, i) => [l, i]).sort(([a, i], [b, j]) => span(a) - span(b) || i - j).map(([l]) => l);

  // The first point out from an end point that's clear of its box and on the grid.
  const exit = (p) => {
    if (p.dx) {
      const j = Y.indexOf(Math.round(p.y));
      if (j < 0) return null;
      const lim = p.x + p.dx * pad;
      const i = p.dx > 0 ? X.findIndex((x) => x >= lim) : X.findLastIndex((x) => x <= lim);
      return i < 0 || walls.some((b) => b.of !== p.of && cuts(b, p.x + p.dx, p.y, X[i], p.y)) ? null : [i, j];
    }
    const i = X.indexOf(Math.round(p.x));
    if (i < 0) return null;
    const lim = p.y + p.dy * pad;
    const j = p.dy > 0 ? Y.findIndex((y) => y >= lim) : Y.findLastIndex((y) => y <= lim);
    return j < 0 || walls.some((b) => b.of !== p.of && cuts(b, p.x, p.y + p.dy, p.x, Y[j])) ? null : [i, j];
  };
  const cuts = (b, x0, y0, x1, y1) => Math.max(x0, x1) > b.x && Math.min(x0, x1) < b.x + b.w && Math.max(y0, y1) > b.y && Math.min(y0, y1) < b.y + b.h;

  // A line that only just misses its box's end point: slide the end point rather than draw a kink.
  const ends = {};
  const straighten = (pts, b, side) => {
    const n = pts.length, [p, q, e] = pts.slice(-3), at = (ends[side] ??= []);
    if (n >= 4) {
      const flat = q[1] === e[1], k = flat ? 1 : 0, off = Math.abs(p[k] - q[k]), v = p[k], lo = flat ? b.y : b.x, len = flat ? b.h : b.w;
      if (off < 15 && v > lo + 12 && v < lo + len - 12 && !(b.top && !flat && e[1] === b.y && v < b.x + b.top.w + 8) && !at.some((x) => Math.abs(x - v) < 10)) {
        pts.splice(n - 3, 3, flat ? [e[0], v] : [v, e[1]]);
        at.push(v);
        return;
      }
    }
    const last = pts.at(-1), before = pts.at(-2);
    at.push(last[1] === before[1] ? last[1] : last[0]);
  };

  for (const l of order) {
    const A = box.get(l.from), Z = box.get(l.to);
    if (!A || !Z || A === Z) continue;
    const mine = (b) => ports.get(b.id).filter((p) => !taken.has(`${b.id}/${p.side}/${p.x}/${p.y}`) && (!l.sides || l.sides.includes(p.side))).map((p) => ({ ...p, of: b.id }));
    const dist = new Float64Array(NX * NY * 2).fill(Infinity), from = new Int32Array(NX * NY * 2).fill(-1), start = new Map(), goal = new Map();
    const heap = [];
    const push = (d, s) => {
      heap.push([d, s]);
      for (let i = heap.length - 1; i > 0; ) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return top;
    };
    const stub = (p, e) => Math.abs(X[e[0]] - p.x) + Math.abs(Y[e[1]] - p.y) + p.off * 0.6 + (p.dx ? crowd("h", p.y, p.x, X[e[0]]) : crowd("v", p.x, p.y, Y[e[1]]));
    for (const p of mine(A)) {
      const e = exit(p);
      if (!e) continue;
      const s = (e[1] * NX + e[0]) * 2 + (p.dx ? 0 : 1), d = stub(p, e);
      if (d < dist[s]) {
        dist[s] = d;
        start.set(s, p);
        push(d, s);
      }
    }
    for (const p of mine(Z)) {
      const e = exit(p);
      if (!e) continue;
      const s = (e[1] * NX + e[0]) * 2 + (p.dx ? 0 : 1), d = stub(p, e);
      if (!goal.has(s) || d < goal.get(s).d) goal.set(s, { p, d });
    }
    let best = Infinity, end = null;
    while (heap.length) {
      const [d, s] = pop();
      if (d >= best) break;
      if (d > dist[s]) continue;
      const dir = s & 1, k = s >> 1, i = k % NX, j = (k / NX) | 0;
      if (goal.has(s) && d + goal.get(s).d < best) [best, end] = [d + goal.get(s).d, s];
      const go = (nk, nd, len, c) => {
        const t = nk * 2 + nd, v = d + len + c + (nd === dir ? 0 : 70);
        if (v < dist[t]) {
          dist[t] = v;
          from[t] = s;
          push(v, t);
        }
      };
      if (i + 1 < NX && openH[k]) go(k + 1, 0, X[i + 1] - X[i], crowd("h", Y[j], X[i], X[i + 1]));
      if (i > 0 && openH[k - 1]) go(k - 1, 0, X[i] - X[i - 1], crowd("h", Y[j], X[i], X[i - 1]));
      if (j + 1 < NY && openV[k]) go(k + NX, 1, Y[j + 1] - Y[j], crowd("v", X[i], Y[j], Y[j + 1]));
      if (j > 0 && openV[k - NX]) go(k - NX, 1, Y[j] - Y[j - 1], crowd("v", X[i], Y[j], Y[j - 1]));
      const turn = k * 2 + (1 - dir);
      if (goal.has(turn) && d + 70 < dist[turn]) {
        dist[turn] = d + 70;
        from[turn] = s;
        push(d + 70, turn);
      }
    }
    if (end == null) continue;
    const z = goal.get(end).p, pts = [[z.x, z.y]];
    let s = end;
    for (;;) {
      pts.push([X[(s >> 1) % NX], Y[((s >> 1) / NX) | 0]]);
      if (from[s] < 0) break;
      s = from[s];
    }
    const a = start.get(s);
    pts.push([a.x, a.y]);
    l.pts = tidy(pts.reverse());
    straighten(l.pts, Z, `${Z.id}/${z.side}`);
    l.pts.reverse();
    straighten(l.pts, A, `${A.id}/${a.side}`);
    l.pts.reverse();
    for (const [b, p] of [[A, a], [Z, z]]) taken.add(`${b.id}/${p.side}/${p.x}/${p.y}`);
    for (let i = 1; i < l.pts.length; i++) {
      const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i];
      if (y0 === y1) laid.h.push({ at: y0, a: Math.min(x0, x1), b: Math.max(x0, x1) });
      else laid.v.push({ at: x0, a: Math.min(y0, y1), b: Math.max(y0, y1) });
    }
  }
  // Boxed in on every side: a straight line is better than none.
  for (const l of out) {
    const A = box.get(l.from), Z = box.get(l.to);
    if (!l.pts && A && Z) l.pts = [[A.x + A.w / 2, A.y + A.h / 2], [Z.x + Z.w / 2, Z.y + Z.h / 2]];
  }
  return out.filter((l) => l.pts);
}

// Without repeated points and points in the middle of a straight run.
export function tidy(pts) {
  const p = pts.filter((a, i) => !i || a[0] !== pts[i - 1][0] || a[1] !== pts[i - 1][1]);
  return p.filter((b, i) => !i || i === p.length - 1 || !((p[i - 1][0] === b[0] && b[0] === p[i + 1][0]) || (p[i - 1][1] === b[1] && b[1] === p[i + 1][1])));
}

// The middle of a path's longest stretch, where a number or a label sits: { x, y, flat, len }.
export function middle(pts, at = 0.5) {
  let best = null;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], len = Math.abs(x1 - x0) + Math.abs(y1 - y0), flat = y0 === y1;
    if (!best || len * (flat ? 1.15 : 1) > best.len * (best.flat ? 1.15 : 1)) best = { x: x0 + (x1 - x0) * at, y: y0 + (y1 - y0) * at, flat, len };
  }
  return best;
}

// The board: card size, and where each part and line goes, for the room there is.
//   nodes, edges: Board.drawn(); flows: model.flows. → { w, h, size, cards: [{ id, x, y, w, h }], lines }
// A line: { key, from, to, route: 1 | 2 | 0, flows: [flow id], pts }. The first two routes get a
// line of their own on each connection they use; every other connection gets one plain line.
export const CHIP = 44; // the label above each card
const SIZES = [
  { size: "big", w: 256, h: 188, gx: 96, gy: 44 },
  { size: "mid", w: 256, h: 112, gx: 72, gy: 36 },
  { size: "small", w: 240, h: 76, gx: 64, gy: 30 },
  { size: "tiny", w: 208, h: 68, gx: 48, gy: 24 },
];
export function layBoard({ nodes, edges, flows = {} }, W, H, { top = 64, side = 56, bottom = 40 } = {}) {
  const maxCols = Math.max(1, Math.min(6, Math.floor((W - 2 * side + 48) / (208 + 48))));
  const { cols, rows, at } = arrange(nodes, edges, Math.max(maxCols, Math.min(3, nodes.length)));
  const needW = (s) => 2 * side + cols * s.w + (cols - 1) * s.gx, needH = (s) => top + bottom + rows * (s.h + CHIP) + (rows - 1) * s.gy;
  const s = SIZES.find((x) => needW(x) <= W && needH(x) <= H) ?? SIZES[3];
  const w = Math.max(W, needW(s)), h = Math.max(H, needH(s));
  const gx = cols > 1 ? Math.min(300, (w - 2 * side - cols * s.w) / (cols - 1)) : 0, gy = rows > 1 ? Math.min(170, (h - top - bottom - rows * (s.h + CHIP)) / (rows - 1)) : 0;
  const x0 = (w - cols * s.w - (cols - 1) * gx) / 2, y0 = top + CHIP + (h - top - bottom - rows * (s.h + CHIP) - (rows - 1) * gy) / 2;
  const cards = nodes.map((n) => {
    const [c, r] = at.get(n.id);
    return { id: n.id, x: Math.round(x0 + c * (s.w + gx)), y: Math.round(y0 + r * (s.h + CHIP + gy)), w: s.w, h: s.h, top: { w: s.w - 52, h: CHIP - 4 } };
  });
  const list = Object.values(flows).sort((a, b) => a.n - b.n);
  const uses = (f, e) => f.steps.some((t) => (t.from === e.from && t.to === e.to) || (t.from === e.to && t.to === e.from));
  const links = edges.flatMap((e) => {
    const on = list.filter((f) => uses(f, e)), main = on.filter((f) => f.n <= 2);
    return main.length ? main.map((f) => ({ ...e, id: `${e.key}/${f.n}`, route: f.n, flows: [f.id, ...on.filter((x) => x.n > 2 && f === main[0]).map((x) => x.id)] })) : [{ ...e, id: `${e.key}/0`, route: 0, flows: on.map((f) => f.id) }];
  });
  const lines = nodes.length ? route(cards, links, { bounds: { x: 8, y: top - 8, w: w - 16, h: h - top }, gap: ["small", "tiny"].includes(s.size) ? 13 : 18 }) : [];
  return { w, h, size: s.size, cards, lines, cols, rows };
}

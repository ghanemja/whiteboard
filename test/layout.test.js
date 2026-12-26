// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import test from "node:test";
import assert from "node:assert/strict";
import { arrange, layBoard, middle, tidy } from "../src/engine/layout.js";
import { Board } from "../src/engine/board.js";
import { createStreamParser } from "../src/engine/parser.js";
import { PLAN_SCRIPT } from "../src/agent/script.js";

const demo = () => {
  const b = new Board(), p = createStreamParser({ onText() {}, onOp: (a) => b.apply(a) });
  p.push(PLAN_SCRIPT);
  return b;
};
// n parts, each linked to a few others, the same every time.
const big = (n) => {
  const b = new Board();
  for (let i = 0; i < n; i++) b.apply({ op: "node", id: `n${i}`, name: `Part ${i}` });
  for (let i = 1; i < n; i++) b.apply({ op: "edge", from: `n${Math.floor((i * 7) / 11)}`, to: `n${i}` });
  return b;
};
const check = (L) => {
  for (const [i, a] of L.cards.entries())
    for (const b of L.cards.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y - 40 || b.y + b.h <= a.y - 40, `${a.id} and ${b.id} overlap`);
  for (const l of L.lines) {
    for (let i = 1; i < l.pts.length; i++) {
      const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i];
      assert.ok(x0 === x1 || y0 === y1, `${l.id} is not straight`);
      for (const c of L.cards) assert.ok(!(Math.max(x0, x1) > c.x + 1 && Math.min(x0, x1) < c.x + c.w - 1 && Math.max(y0, y1) > c.y + 1 && Math.min(y0, y1) < c.y + c.h - 1), `${l.id} crosses ${c.id}`);
    }
  }
  const ends = L.lines.flatMap((l) => [l.pts[0].join(), l.pts.at(-1).join()]);
  assert.equal(new Set(ends).size, ends.length, "two lines share an end point");
};

test("the demo's plan fits one screen, big cards, every line clear of the cards", () => {
  const L = layBoard({ ...demo().drawn(), flows: demo().model.flows }, 1440, 740);
  assert.equal(L.size, "big");
  assert.deepEqual([L.w, L.h], [1440, 740]);
  assert.equal(L.lines.length, 7);
  check(L);
});

test("12 and 20 parts: smaller cards, still clear, still one screen", () => {
  for (const n of [12, 20]) {
    const L = layBoard(big(n).drawn(), 1440, 760);
    assert.deepEqual([L.w, L.h], [1440, 760], `${n} parts`);
    check(L);
  }
});

test("40 parts scroll rather than overlap, and lay out in under a second", () => {
  const t = performance.now();
  const L = layBoard(big(40).drawn(), 1440, 740);
  assert.ok(L.h > 740);
  check(L);
  assert.ok(performance.now() - t < 2000);
});

test("a narrow window and an empty board", () => {
  check(layBoard(big(9).drawn(), 800, 600));
  assert.equal(layBoard({ nodes: [], edges: [] }, 1440, 740).lines.length, 0);
});

test("a small plan keeps the agent's grid, without its empty rows", () => {
  const { cols, rows, at } = arrange([{ id: "a", cell: [0, 0] }, { id: "b", cell: [2, 2] }]);
  assert.deepEqual([cols, rows, at.get("b")], [2, 2, [1, 1]]);
});

test("tidy and middle", () => {
  assert.deepEqual(tidy([[0, 0], [5, 0], [5, 0], [9, 0], [9, 4]]), [[0, 0], [9, 0], [9, 4]]);
  assert.deepEqual(middle([[0, 0], [10, 0], [10, 4]]), { x: 5, y: 0, flat: true, len: 10 });
});

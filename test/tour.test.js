// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
// The guided tour's steps: which one you're on, when it moves on, where it points, and when the
// demo waits for you.
import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, back, holds, isFresh, next, pointAt, startTour, stepOf, TOUR, waiting } from "../src/engine/tour.js";

const base = { stage: null, phase: null, gate: false, edits: 0, answered: 0, permission: false, permissions: 0, testCaused: false, opened: [], finished: false, reviews: 0, screen: "start", decision: null, fixed: null };
const at = (t) => stepOf(t).id;
const plan = { ...base, screen: "board", stage: "planning", phase: "planning", decision: { lid: "decision:d3", node: "vdb" } };

test("every step says what to do, and can finish", () => {
  assert.equal(new Set(TOUR.map((s) => s.id)).size, TOUR.length);
  for (const s of TOUR) assert.ok(s.title && s.text && (s.next || s.done), s.id);
  assert.ok(TOUR.at(-1).finish);
});

test("a whole tour: each step waits for its action, then moves on by itself", () => {
  let t = startTour(base), c = plan;
  assert.equal(advance(t, base), t, "the welcome waits for Start");
  t = next(t, base);
  assert.equal(advance(t, c), t, "still planning");
  t = advance(t, (c = { ...c, gate: true }));
  assert.equal(at(t), "answer");
  assert.equal(pointAt(t, c), '[data-tour="main"]');
  assert.equal(pointAt(t, { ...c, opened: ["question:q1"] }), '[data-tour="choices"]');
  t = advance(t, (c = { ...c, answered: 1 }));
  assert.equal(at(t), "choose");
  assert.equal(pointAt(t, c), '[data-part="vdb"]');
  t = advance(t, (c = { ...c, edits: 1 }));
  assert.equal(at(t), "approve");
  t = advance(t, (c = { ...c, gate: false, stage: "building", phase: "implementation", edits: 0 }));
  assert.equal(at(t), "permission");
  assert.ok(waiting(stepOf(t), c) && !pointAt(t, c));
  c = { ...c, permission: true };
  assert.equal(waiting(stepOf(t), c), null);
  t = advance(t, (c = { ...c, permission: false, permissions: 1, phase: "verification" }));
  assert.equal(at(t), "failed");
  c = { ...c, testCaused: true, fixed: { lid: "decision:d2", node: "worker" } };
  assert.equal(advance(t, c), t);
  assert.equal(pointAt(t, c), '[data-part="worker"]');
  t = advance(t, (c = { ...c, opened: ["decision:d2"] }));
  assert.equal(at(t), "review");
  t = advance(t, (c = { ...c, phase: "complete", finished: true, reviews: 1 }));
  assert.equal(at(t), "views");
  t = advance(t, (c = { ...c, screen: "views" }));
  assert.equal(at(t), "finish");
  assert.equal(next(t, c), t);
});

test("approving early skips the plan's steps", () => {
  const t = advance(next(startTour(base), base), { ...plan, gate: true });
  assert.equal(at(advance(t, { ...plan, stage: "building", phase: "implementation" })), "permission");
});

test("Back waits for Next, and a step's action runs once", () => {
  const t0 = startTour(base), t1 = next(t0, base), b = back(t1, base);
  assert.ok(isFresh(null, t0) && isFresh(t0, t1) && !isFresh(t1, b) && !isFresh(b, next(b, base)));
});

test("the demo holds at the failed check only while that step waits for you", () => {
  let t = startTour(base);
  while (at(t) !== "failed") t = next(t, plan);
  const c = { ...plan, stage: "building", phase: "verification", testCaused: true, fixed: { lid: "decision:d2", node: "worker" } };
  assert.ok(holds(t, "verify", c) && !holds(t, "build", c) && !holds(null, "verify", c));
  assert.ok(!holds(t, "verify", { ...c, opened: ["decision:d2"] }));
});

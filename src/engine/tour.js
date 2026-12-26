// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The guided tour: the scripted demo as a lesson. Each step says one thing, points at it, and
// waits until you've done it; then the tour moves on by itself. Pure, so it's tested without a
// browser: App builds a context (ctx) on every render and feeds it to advance().
//
// ctx: { stage, phase, gate, edits, answered, permission, permissions, testCaused, opened: [lid],
//        finished, reviews, screen: "board" | "views", question, decision, fixed }
//   question, decision, fixed: the parts to point at (or null)
// A step's done(ctx, start) gets the context from when the step began. A step also counts as done
// once the run has moved past it, so the tour never waits for something that can't happen any more.

const LATE = ["deployment", "complete"];
const part = (id) => (id ? `[data-part="${id}"]` : null);
const MAIN = '[data-tour="main"]';

export const TOUR = [
  {
    id: "welcome", next: true, enter: "demo",
    title: "Check a plan before it’s built",
    text: "A coding agent draws what it’s about to build. This is a sample run, so nothing on your computer changes.",
  },
  {
    id: "plan",
    title: "It’s drawing the plan",
    text: "Each picture is a part of the app. The two thick lines are what people do with it.",
    done: (c) => c.gate || c.stage === "building",
  },
  {
    id: "answer",
    title: "It has a question for you",
    text: "Yellow always means it needs you. Pick an answer.",
    done: (c, s) => c.answered > s.answered || c.stage === "building",
    at: (c) => (c.opened.some((l) => l.startsWith("question:")) ? '[data-tour="choices"]' : MAIN),
  },
  {
    id: "choose",
    title: "Change one of its choices",
    text: "Open this part and pick something else. You can undo it.",
    done: (c, s) => c.edits > s.edits || c.stage === "building",
    at: (c) => (c.opened.includes(c.decision?.lid) ? '[data-tour="choices"]' : part(c.decision?.node)),
  },
  {
    id: "approve",
    title: "Approve it",
    text: "Your answer and your change go with it.",
    done: (c) => c.stage === "building",
    at: () => MAIN,
  },
  {
    id: "permission",
    title: "It asks before running a command",
    text: "Allow this one, or say no and it finds another way.",
    wait: (c) => (c.permission ? null : "Building. A command is coming up."),
    done: (c, s) => c.permissions > s.permissions || LATE.includes(c.phase),
    at: (c) => (c.permission ? '[data-tour="permit"]' : null),
  },
  {
    id: "failed", release: "verify",
    title: "A check failed, so it changed its mind",
    text: "It found the right page 41 times out of 50 and needed 45. Open this part to see what it changed.",
    wait: (c) => (c.testCaused ? null : "Testing its own choices."),
    done: (c, s) => (c.testCaused && c.opened.includes(c.fixed?.lid)) || c.phase === "complete",
    at: (c) => (c.testCaused ? part(c.fixed?.node) : null),
  },
  {
    id: "review",
    title: "Check what it told you",
    text: "The review compares what the agent said with the files and the tests. One claim isn’t true.",
    wait: (c) => (c.finished ? null : "Finishing up."),
    done: (c, s) => c.reviews > s.reviews,
    at: (c) => (c.finished ? MAIN : null),
  },
  {
    id: "views",
    title: "Take it with you",
    text: "See every diagram of this plan, and download it for PowerPoint, Word or PDF.",
    done: (c) => c.screen === "views",
    at: () => '[data-tour="views"]',
  },
  { id: "finish", next: true, finish: true, title: "That’s all of it", text: "Start your own from New board." },
];

// A fresh tour, at the first step.
export function startTour(ctx) {
  return { i: 0, max: 0, manual: false, start: ctx };
}

export const stepOf = (tour) => (tour ? TOUR[tour.i] : null);

// Is this step waiting for something to happen first (and what to say meanwhile)?
export const waiting = (step, ctx) => step?.wait?.(ctx) ?? null;

// Move on through every step that's done. A step you came back to (Back) waits for Next,
// or it would skip itself straight away. Returns the same object when nothing changes.
export function advance(tour, ctx) {
  if (!tour) return tour;
  let t = tour;
  while (!t.manual && t.i < TOUR.length - 1) {
    const step = TOUR[t.i];
    if (step.next || !step.done?.(ctx, t.start)) break;
    t = enter(t, t.i + 1, ctx);
  }
  return t;
}

const enter = (t, i, ctx) => ({ i, max: Math.max(t.max, i), manual: false, start: ctx });

// Next (a step with no action to wait for, or one you came back to) and Skip step: on to the next one.
export function next(tour, ctx) {
  if (!tour || tour.i >= TOUR.length - 1) return tour;
  return enter(tour, tour.i + 1, ctx);
}

// Back: show the previous step again. It waits for Next, whatever the run's state.
export function back(tour, ctx) {
  if (!tour || tour.i === 0) return tour;
  return { ...tour, i: tour.i - 1, manual: true, start: ctx };
}

// The step was just reached for the first time (so its enter action, like starting the demo, runs once).
export const isFresh = (prev, tour) => !!tour && tour.i > (prev?.max ?? -1) && tour.i === tour.max;

// The demo pauses at a checkpoint (`<board op="tour" at="…"/>` in its script) only while the step
// that's about it waits for you; otherwise it plays straight through.
export function holds(tour, at, ctx) {
  const step = stepOf(tour);
  return !!step && step.release === at && !step.done?.(ctx, tour.start);
}

// The element a step points at, as a selector, or null.
export const pointAt = (tour, ctx) => stepOf(tour)?.at?.(ctx) ?? null;

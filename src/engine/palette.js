// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Phases, and the states of a decision and its check.
// No imports, so the Timeline's pure functions load under `node --test`.

export const PHASES = [
  { key: "planning", label: "Planning", short: "Plan" },
  { key: "implementation", label: "Implementation", short: "Build" },
  { key: "verification", label: "Verification", short: "Verify" },
  { key: "deployment", label: "Deployment", short: "Ship" },
];

// A technical decision is a diamond (the flowchart shape for a decision), numbered,
// pinned to the components it affects. Its reasoning is in the Plan tab.
export const DECISION = {
  proposed: { stroke: "#6741d9", fill: "#f3f0ff", dash: "dashed" },
  accepted: { stroke: "#6741d9", fill: "#e5dbff", dash: "solid" },
  changed: { stroke: "#1971c2", fill: "#d0ebff", dash: "solid" },
  rejected: { stroke: "#adb5bd", fill: "#f1f3f5", dash: "dotted" },
};

// Proof marks: a decision's check passed or failed (pending is a dashed "?").
export const PROOF = {
  pass: { color: "#2f9e44", glyph: "✓" },
  fail: { color: "#e03131", glyph: "✗" },
};

export const YOU = { stroke: "#c2255c", fill: "#ffdeeb" }; // the user, wherever the board shows them

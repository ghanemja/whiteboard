// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The run, written up for people who weren't there: a pull request summary, and its decisions as
// decision records (ADRs). Only what the record holds: what the board says, what git changed, and
// what the checks showed. A check that never ran says so. Pure, like logfile.js.
//
//   prSummary({ model, changes, commits, lastTest, review }) → Markdown, for a PR description
//   decisionRecords(model, { date }) → Markdown, one record per decision

import { toMermaid } from "./views.js";

const line = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const cell = (s) => line(s).replace(/\|/g, "\\|");
const PROOF = { pass: "✓ Proven", fail: "✗ Failed" };
const byN = (model) => Object.values(model.decisions ?? {}).sort((a, b) => a.n - b.n);

export function prSummary({ model, changes = [], commits = 0, lastTest = null, review = null }) {
  const out = [`# ${line(model.project) || "Changes"}`, ""];
  if (model.goal) out.push(line(model.goal), "");

  const kept = byN(model).filter((d) => d.state !== "rejected");
  if (kept.length) {
    out.push("## Decisions", "", "| | Decision | Chose | Over | Check |", "| --- | --- | --- | --- | --- |");
    for (const d of kept) out.push(`| D${d.n} | ${cell(d.title)} | ${cell(d.chose)} | ${cell(d.over?.join(", ")) || "–"} | ${PROOF[d.proof] ?? "Not checked"}${d.proof_by ? `: ${cell(d.proof_by)}` : ""} |`);
    out.push("");
  }
  if (Object.keys(model.nodes ?? {}).length) out.push("## Architecture", "", "```mermaid", toMermaid(model).trimEnd(), "```", "");

  if (changes.length) {
    const sum = (k) => changes.reduce((a, f) => a + (f[k] ?? 0), 0);
    out.push("## Changes", "", `${changes.length} file${changes.length === 1 ? "" : "s"}, +${sum("add")} −${sum("del")}${commits ? "" : ", not committed yet"}`, "");
    const listed = new Set();
    for (const n of Object.values(model.nodes ?? {})) {
      if (!n.diff) continue;
      out.push(`- **${line(n.name)}**: ${n.diff.files.map((f) => `\`${f}\``).join(", ")}`);
      n.diff.files.forEach((f) => listed.add(f));
    }
    const rest = changes.filter((f) => !listed.has(f.path));
    if (rest.length) out.push(`- **Not on the board**: ${rest.map((f) => `\`${f.path}\``).join(", ")}`);
    out.push("");
  }
  if (lastTest) out.push("## Tests", "", `${lastTest.ok ? "✓" : "✗"} \`${line(lastTest.label)}\`${lastTest.pass != null ? `: ${lastTest.pass} passed${lastTest.fail ? `, ${lastTest.fail} failed` : ""}` : ""}`, "");

  const look = (review ?? []).filter((r) => r.tone === "bad" || r.tone === "warn");
  if (look.length) {
    out.push("## Worth a look", "");
    for (const r of look) out.push(`- [ ] ${r.text}${r.links.length ? `: ${r.links.map((l) => line(l.label)).join(", ")}` : ""}`);
    out.push("");
  }
  return `${out.join("\n").trimEnd()}\n`;
}

const STATUS = { proposed: "Proposed", accepted: "Accepted", changed: "Accepted (changed during the run)", rejected: "Rejected" };

export function decisionRecords(model, { date = "" } = {}) {
  const ds = byN(model);
  const out = [`# ${[line(model.project), "decision records"].filter(Boolean).join(": ")}`, ""];
  if (!ds.length) return `${out.join("\n")}No decisions were recorded.\n`;
  for (const d of ds) {
    const name = (id) => model.nodes?.[id]?.name ?? id;
    out.push(`## ${String(d.n).padStart(3, "0")}. ${line(d.title)}`, "");
    out.push(`- **Status:** ${STATUS[d.state] ?? d.state}`);
    if (date) out.push(`- **Date:** ${date}`);
    if (d.affects?.length) out.push(`- **Shapes:** ${d.affects.map((a) => line(name(a))).join(", ")}`);
    if (d.builds_on?.length) out.push(`- **Builds on:** ${d.builds_on.map((b) => (model.decisions[b] ? `D${model.decisions[b].n}` : b)).join(", ")}`);
    out.push("");
    if (d.why || d.evidence?.length) {
      out.push("### Context", "");
      if (d.why) out.push(line(d.why), "");
      if (d.evidence?.length) out.push(...d.evidence.map((e) => `- ${line(e)}`), "");
    }
    out.push("### Decision", "", line(d.chose), "");
    if (d.was?.length) out.push(`Before that: ${d.was.map(line).join(", then ")}.${d.cause ? ` Changed because ${d.cause.who === "you" ? "you asked" : "a check failed"}: ${line(d.cause.text)}` : ""}`, "");
    if (d.over?.length) out.push("### Options not taken", "", ...d.over.map((o) => `- ${line(o)}`), "");
    out.push("### Check", "", `${d.verify ? `${line(d.verify)}. ` : ""}${PROOF[d.proof] ?? "Not checked"}${d.proof_by ? `: ${line(d.proof_by)}` : ""}`.replace(/\.\. /, ". "), "");
  }
  return `${out.join("\n").trimEnd()}\n`;
}

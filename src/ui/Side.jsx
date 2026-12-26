// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The side panel: the conversation, with what git and the tests say about each claim, or the
// review of a finished run. Nothing here is needed to steer the agent; it's there to read.
import { useEffect, useRef, useState } from "react";
import { PHASES } from "../engine/palette.js";
import { describeEdit, fmt } from "../engine/timeline.js";
import { split } from "../engine/board.js";
import { Close, Rich } from "./bits.jsx";
import { FileDiff } from "./Files.jsx";
import { plural, STAGE } from "./show.js";

const DID = { read: "Read", search: "Searched for", edit: "Edited", write: "Wrote", command: "Ran", tool: "Used" };
const TASK = { done: "Done", building: "Now", failed: "Failed", todo: "Next" };
const SAYS = { ok: "Checked", bad: "Not true", unknown: "Can’t tell" };

function Drawer({ title, onClose, children, scroller }) {
  const head = useRef(null);
  useEffect(() => head.current?.focus(), [title]);
  return (
    <aside className="side" role="dialog" aria-label={title} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), onClose())}>
      <div className="pop-head">
        <h2 ref={head} tabIndex={-1}>{title}</h2>
        <Close onClick={onClose} />
      </div>
      <div className="side-body" ref={scroller} tabIndex={0} role="region" aria-label={title}>{children}</div>
    </aside>
  );
}

export function Conversation({ s, at, onShow, onClose, onLog }) {
  const box = useRef(null), stick = useRef(true);
  const { messages } = s.transcript, receipts = s.receipts(), tasks = Object.values(s.board.model.tasks);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (at) return document.getElementById(at)?.scrollIntoView({ block: "center" });
    const on = () => (stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60);
    el.addEventListener("scroll", on);
    el.scrollTop = el.scrollHeight;
    return () => el.removeEventListener("scroll", on);
  }, [at]);
  useEffect(() => {
    if (!at && stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  });
  return (
    <Drawer title="Conversation" onClose={onClose} scroller={box}>
      {tasks.length > 0 && (
        <div className="steps">
          {PHASES.map((p) => {
            const ts = tasks.filter((t) => t.phase === p.key).sort((a, b) => a.slot - b.slot);
            return ts.length > 0 && (
              <section key={p.key}>
                <h3>{p.label}</h3>
                <ul>{ts.map((t) => <li key={t.id} className={`t-${t.status}`}><span>{t.text}</span><small>{TASK[t.status]}</small></li>)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {messages.map((m) => (m.role === "agent" ? <Said key={m.id} m={m} receipts={receipts} onShow={onShow} at={at} /> : m.role === "notice" ? <p key={m.id} className="notice">{m.text}</p> : <You key={m.id} m={m} />))}
      {s.result && s.mode === "agent" && <p className="muted">{[s.result.turns && plural(s.result.turns, "turn"), s.result.cost != null && `$${s.result.cost.toFixed(2)}`].filter(Boolean).join(", ")}</p>}
      <div className="acts"><button type="button" className="quiet" onClick={onLog}>Download the log</button></div>
    </Drawer>
  );
}

function You({ m }) {
  const edits = m.decisions ?? [];
  const what = { chat: m.text, approve: edits.length ? "Approved, with changes" : "Approved the plan", edits: null, permission: `${{ allow: "Allowed", "allow-all": "Allowed every command, starting with", deny: "Said no to" }[m.decision] ?? ""} ${m.detail ?? ""}` }[m.kind];
  return (
    <div className="you" id={m.id}>
      {what && <p>{what}</p>}
      {edits.length > 0 && <ul>{edits.map((d) => <li key={d.key}>{describeEdit(d)}</li>)}</ul>}
    </div>
  );
}

function Said({ m, receipts, onShow, at }) {
  const out = [];
  let para = [];
  const flush = () => {
    if (para.length) out.push(<p key={out.length}>{para}</p>);
    para = [];
  };
  for (const it of m.items) {
    if (it.type === "s") {
      const r = receipts.get(it.id), lid = [...it.ids].find((l) => /^(node|decision|question|part|table):/.test(l));
      para.push(
        <span key={it.id} id={it.id} className={it.id === at ? "found" : undefined}>
          {lid ? <button type="button" className="says" onClick={() => onShow(lid)}><Rich text={it.text} /></button> : <Rich text={it.text} />}
          {r && <em className={`receipt r-${r.verdict}`} title={r.claims?.map((c) => c.why).join("\n")}>{SAYS[r.verdict]}</em>}{" "}
        </span>,
      );
    } else {
      flush();
      if (it.type === "phase") out.push(<h3 key={out.length}>{STAGE[it.key]}</h3>);
      if (it.type === "act") out.push(<p key={it.id} className={`act${it.ok === false ? " bad" : ""}`}>{DID[it.kind] ?? "Used"} <code>{it.labels.join(", ")}</code>{it.summary && <small>{it.summary}</small>}</p>);
    }
  }
  flush();
  return <div className="agent">{out}</div>;
}

export function Review({ s, rows, onShow, onSentence, onClose, onCopy, onRecords }) {
  const files = s.changes ? [...s.changes.values()] : [], m = s.board.model;
  const go = (lid) => {
    const [kind, id] = split(lid);
    if (kind === "sentence") onSentence(id);
    else if (kind !== "code") onShow(lid);
  };
  const owned = Object.values(m.nodes).filter((n) => n.diff), by = new Map(files.map((f) => [f.path, f]));
  return (
    <Drawer title="Review" onClose={onClose}>
      <div className="rows-in">
        {rows.map((r) => (
          <div key={r.key} className={`check c-${r.tone}`}>
            <b>{r.text}</b>
            <span>{r.links.map((l, i) => (l.lid && !l.lid.startsWith("code") ? <button key={i} type="button" className="quiet" title={l.title} onClick={() => go(l.lid)}>{l.label}</button> : <code key={i} title={l.title}>{l.label}</code>))}</span>
          </div>
        ))}
      </div>
      {files.length > 0 && <h3>Files changed</h3>}
      {owned.map((n) => (
        <div key={n.id} className="diffs"><h4>{n.name}</h4>{n.diff.files.map((p) => by.get(p) && <FileDiff key={p} f={by.get(p)} />)}</div>
      ))}
      {m.unowned.length > 0 && <div className="diffs"><h4>Not part of the plan</h4>{m.unowned.map((f) => <FileDiff key={f.path} f={by.get(f.path) ?? f} />)}</div>}
      <div className="acts">
        <button type="button" className="box" onClick={onCopy}>Copy as a pull request</button>
        <button type="button" className="quiet" onClick={onRecords}>Decision records</button>
      </div>
    </Drawer>
  );
}

// A replay's position, with your moves and failed tests marked on it.
export function Scrubber({ s }) {
  const events = s.replay.events, tl = s.board.tl, end = events.at(-1)?.t || 1, timer = useRef(null), [drag, setDrag] = useState(null), t = Math.min(drag ?? s.replayT, end);
  return (
    <label className="scrub">
      <span className="sr">Position in the replay</span>
      <input type="range" min={0} max={end} step={Math.max(1, Math.round(end / 400))} value={t} aria-valuetext={`${fmt(t)} of ${fmt(end)}`}
        onChange={(e) => { const v = +e.target.value; clearTimeout(timer.current); setDrag(v); timer.current = setTimeout(async () => { await s.seekReplay(v); setDrag(null); }, 80); }} />
      <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 8">
        {(tl?.you ?? []).map((y, i) => <rect key={i} x={(y.t / end) * 994} width="6" height="8" fill="#ffcc33" stroke="#0d2440" />)}
        {(tl?.tests ?? []).filter((k) => k.ok === false).map((k, i) => <rect key={`t${i}`} x={(k.t / end) * 994} width="6" height="8" fill="#b8261a" />)}
      </svg>
      <span>{fmt(t)} of {fmt(end)}</span>
    </label>
  );
}

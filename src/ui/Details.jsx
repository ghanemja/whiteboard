// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The pop-up on a part: the decision or question behind it, and one level in, what's inside it,
// its changed files, and the ways to change it. It sits beside the part, joined by a line.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { split } from "../engine/board.js";
import { partsOf, tagCase } from "../engine/views.js";
import { clip, plain, plural, score, tag } from "./show.js";
import { FileDiff } from "./Files.jsx";
import { Close } from "./bits.jsx";

const W = 400;

// Beside the part, never on it: right if there's room, else left, else a sheet along the bottom.
function place(box, view, scroll, h) {
  if (!box) return null;
  const sx = scroll.current?.scrollLeft ?? 0, sy = scroll.current?.scrollTop ?? 0, cy = box.label ? box.y - 28 : box.y + 40;
  let x = Math.min(box.x + box.w + 64, sx + view.w - W - 16);
  const right = x >= box.x + box.w + 12;
  if (!right) x = Math.max(sx + 16, box.x - 64 - W);
  if (!right && x + W > box.x - 12) return null;
  const lo = sy + (h < view.h - 80 ? 60 : 12), hi = sy + view.h - h - 12;
  const y = Math.max(lo, Math.min(cy - 40, Math.max(lo, hi)));
  const edge = box.label ? box.x + 20 : right ? box.x + box.w : box.x, from = right ? edge : x + W, to = right ? x : edge;
  return { x, y, line: { left: from, top: Math.max(y + 20, cy) - 1, width: to - from } };
}

export function PopUp({ at, title, label, onClose, children, focusKey }) {
  const ref = useRef(null), head = useRef(null), [h, setH] = useState(320);
  useLayoutEffect(() => {
    const now = ref.current?.offsetHeight;
    if (now && Math.abs(now - h) > 1) setH(now);
  });
  useEffect(() => head.current?.focus({ preventScroll: true }), [focusKey]);
  const p = at && place(at.box, at.view, at.scroll, h);
  return (
    <>
      {p && <span className="tie" aria-hidden="true" style={p.line} />}
      <section ref={ref} role="dialog" aria-label={label ?? title} className={`popup${p ? "" : " sheet"}`} style={p ? { left: p.x, top: p.y, maxHeight: at.view.h - 24 } : undefined}>
        <div className="pop-head">
          <h2 ref={head} tabIndex={-1}>{title}</h2>
          <Close onClick={onClose} />
        </div>
        {children}
      </section>
    </>
  );
}

const Row = ({ a, b, onClick }) => (
  <div className="row">
    {onClick ? <button type="button" className="rowlink" onClick={onClick}><b>{a}</b><span>{b}</span></button> : <><b>{a}</b><span>{b}</span></>}
  </div>
);

export function Details({ s, open, at, live, screens, onGo, onClose, onNext, onEdited, onSend, onTrace, onCapture, onDropScreen }) {
  const b = s.board, m = b.model, { node, lid, mode } = open;
  const n = b.drawn().nodes.find((x) => x.id === node);
  const lids = b.pinned()[node] ?? [];
  const set = (more) => onGo({ ...open, ...more });
  const [kind, id] = lid ? split(lid) : [];
  const d = kind === "decision" ? m.decisions[id] : null, q = kind === "question" ? m.questions[id] : null;
  const shell = (title, body) => <PopUp at={at} title={title} onClose={onClose} focusKey={`${node}/${lid}/${mode}`}>{body}</PopUp>;
  if (!n) return null;

  // ---- one you've changed yourself and not sent ----
  const mine = b.edits.find((e) => !e.sent && ((e.kind === "add" && e.elId === node) || (e.kind === "remove" && e.node === node)));
  if (mine && mode !== "inside")
    return shell(n.name, <>
      <p>{mine.kind === "add" ? "You added this part. The agent plans it when you send your changes." : "The agent takes this out when you send your changes."}</p>
      <div className="acts"><button type="button" className="quiet" onClick={() => { b.drop((e) => e === mine); onEdited("Undone"); onClose(); }}>{mine.kind === "add" ? "Take it off" : "Keep it after all"}</button></div>
    </>);

  // ---- what's inside, its files, and changing it ----
  if (mode === "files") return Files();
  if (mode === "change") return Change();
  if (mode === "inside" || (!d && !q)) return Inside();

  const todo = b.todo().filter((l) => l !== lid), others = lids.filter((l) => l !== lid);
  const reply = b.replies.get(lid), asked = b.edits.some((e) => e.sticker === "why" && e.decision === id && !e.answered);
  const foot = (acts) => <>
    <div className="acts">
      {acts}
      {todo.length > 0 && live && <button type="button" className="box" onClick={() => onNext(lid)}>Next</button>}
    </div>
    {others.length > 0 && (
      <div className="rows-in">
        {others.map((l) => {
          const [k, i] = split(l), x = k === "decision" ? m.decisions[i] : m.questions[i];
          return <Row key={l} a={x.title ?? x.text} b={b.needsYou(l) ? "Needs you" : k === "decision" ? (x.proof === "fail" ? "Failed" : clip(b.chosen(x), 22)) : clip(b.answerTo(x) ?? (x.kind === "question" ? "Not answered" : "Assumed"), 22)} onClick={() => set({ lid: l, mode: null })} />;
        })}
      </div>
    )}
  </>;
  const inside = <button type="button" className="quiet" onClick={() => set({ mode: "inside" })}>See inside</button>;

  if (q) {
    const picked = b.answerTo(q), can = live && q.state === "open", fixed = q.kind === "assumption";
    return shell(fixed ? "It’s assuming this" : q.text, <>
      {fixed && <p>{q.text}</p>}
      {!fixed && q.options.length > 0 && <Choices label="Answers" list={[...q.options, ...(picked && !q.options.includes(picked) ? [picked] : [])]} on={picked} disabled={!can} pick={(t) => { b.answer(q.id, t); onEdited(`${tag(m, lid)}: ${t}`); }} />}
      {!fixed && can && !picked && <p>{q.options.length ? "Pick one, or type your own answer below." : "Type your answer below."}</p>}
      {fixed && q.state === "confirmed" && <p className="muted">You confirmed this.</p>}
      {picked && fixed && <p className="muted">You corrected it: {picked}</p>}
      {m.decisions[q.about] && <p className="muted">Affects D{m.decisions[q.about].n}: {m.decisions[q.about].title}</p>}
      {foot(<>
        {fixed && can && <button type="button" className="quiet" onClick={() => { s.confirmAssumption(q); onEdited("Confirmed"); }}>That’s right</button>}
        {inside}
      </>)}
    </>);
  }

  // ---- a decision ----
  const choice = b.chosen(d), failed = d.proof === "fail" && choice === d.chose && mode !== "pick";
  const sc = failed && score(d), list = [d.chose, ...d.over.filter((o) => o !== d.chose), ...(choice !== d.chose && !d.over.includes(choice) ? [choice] : [])];
  const dropping = b.edits.some((e) => e.kind === "reject" && e.decision === d.id);
  return shell(d.title, <>
    {failed && (
      <>
        <p className="bad">{sc ? `Passed ${sc.got} of ${sc.of}.${sc.need ? ` It needs ${sc.need}.` : ""}` : "Its check failed."}</p>
        {sc && sc.of <= 60 && <Meter {...sc} />}
        <p>{plain(d.proof_by)}</p>
      </>
    )}
    {!failed && <Choices label="Choices" list={list} on={dropping ? null : choice} first={d.cause?.who === "you" ? "Your pick" : "Agent’s pick"} disabled={!live} pick={(t) => { b.choose(d.id, t); onEdited(`D${d.n}: ${clip(t, 40)}`); }} />}
    {dropping && <p>You’re dropping this decision.</p>}
    {d.needs && b.needsYou(lid) && <p><b>Why it’s asking:</b> {d.needs}</p>}
    {!failed && d.why && <p>{plain(d.why)}</p>}
    {d.was.length > 0 && <p className="muted">Was {clip(d.was.at(-1), 80)}.{d.cause?.text ? ` Changed because ${d.cause.who === "you" ? "you asked" : "a check failed"}: ${clip(plain(d.cause.text), 90)}` : ""}</p>}
    {reply && <p className="reply"><b>Agent:</b> {plain(reply.text)}</p>}
    {asked && !reply && <p className="muted">Asking…</p>}
    {d.verify && !failed && <p className="muted">{d.proof === "pass" ? `Passed: ${plain(d.proof_by || d.verify)}` : `Check: ${plain(d.verify)}`}</p>}
    {foot(<>
      {failed && live && d.over.length > 0 && <button type="button" className="quiet" onClick={() => set({ mode: "pick" })}>Pick another</button>}
      {failed && live && <button type="button" className="quiet" onClick={() => { onSend(`About D${d.n} (${d.title}): accept this result as it is, and carry on.`); onClose(); }}>Accept it</button>}
      {!failed && inside}
      {!failed && live && !reply && !asked && <button type="button" className="quiet" onClick={() => { const e = b.mark("why", lid); s.sendEdits(b.diff().filter((x) => x.key === e.key)); onEdited(""); }}>Ask why</button>}
      {!failed && live && s.awaitingApproval && !dropping && <button type="button" className="quiet" onClick={() => { b.reject(d.id); onEdited(`Dropping D${d.n}`); }}>Drop it</button>}
    </>)}
  </>);

  function Inside() {
    const parts = partsOf(m, node), files = n.diff?.files ?? [], shots = screens.filter((x) => x.of === node);
    const links = b.drawn().edges.filter((e) => e.from === node || e.to === node), first = lids[0];
    const reply = b.replies.get(`node:${node}`);
    return shell(d || q || mode === "inside" ? `Inside ${n.name}` : n.name, <>
      {shots.map((x) => (
        <figure key={x.id} className="shot"><img src={x.src} alt={`Screenshot of ${n.name}`} />{live && !x.sample && <button type="button" className="quiet" onClick={() => onDropScreen(x.id)}>Remove</button>}</figure>
      ))}
      {n.libs?.length > 0 && <p className="muted">Built with {n.libs.join(", ")}</p>}
      {reply && <p className="reply"><b>Agent:</b> {plain(reply.text)}</p>}
      {parts.length > 0 ? <div className="rows-in scroll">{parts.map((p) => <Row key={p.id} a={p.name} b={p.table ? plural(p.table.columns.length, "column") : p.kind} />)}</div> : <p>The agent hasn’t said what’s in here yet.</p>}
      {links.length > 0 && (
        <div className="rows-in scroll" aria-label="Connections">
          {links.map((e) => {
            const other = e.from === node ? e.to : e.from;
            return <Row key={e.key} a={`${e.from === node ? "To" : "From"} ${b.nameOf(other)}`} b={clip(e.api ?? tagCase(e.via) ?? "", 24)} />;
          })}
        </div>
      )}
      <div className="acts">
        {first && <button type="button" className="quiet" onClick={() => set({ lid: lid ?? first, mode: null })}>Back</button>}
        {files.length > 0 && <button type="button" className="quiet" onClick={() => set({ mode: "files" })}>{plural(files.length, "changed file")}</button>}
        {live ? <button type="button" className="quiet" onClick={() => set({ mode: "change" })}>Change this part</button> : <button type="button" className="quiet" onClick={() => onTrace(`node:${node}`)}>What depends on it</button>}
      </div>
    </>);
  }

  function Files() {
    const by = new Map(b.changes.map((f) => [f.path, f]));
    return shell(`Changed in ${n.name}`, <>
      <div className="diffs">{(n.diff?.files ?? []).map((p) => by.get(p) && <FileDiff key={p} f={by.get(p)} />)}</div>
      <div className="acts"><button type="button" className="quiet" onClick={() => set({ mode: "inside" })}>Back</button></div>
    </>);
  }

  function Change() {
    return <ChangePart shell={shell} b={b} n={n} node={node} set={set} onEdited={onEdited} onClose={onClose} onTrace={onTrace} onCapture={onCapture} />;
  }
}

function ChangePart({ shell, b, n, node, set, onEdited, onClose, onTrace, onCapture }) {
  const [name, setName] = useState(n.name), [to, setTo] = useState("");
  const free = b.drawn().nodes.filter((x) => x.id !== node && !x.added && !x.removing && !b.model.edges[`${node}>${x.id}`]);
  const cuts = b.drawn().edges.filter((e) => (e.from === node || e.to === node) && !e.added);
  return shell(`Change ${n.name}`, <>
    <form className="field-row" onSubmit={(e) => { e.preventDefault(); if (b.renamePart(node, name)) onEdited(`Renamed to ${name.trim()}`); }}>
      <label htmlFor="part-name">Name</label>
      <input id="part-name" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="box" disabled={!name.trim() || name.trim() === n.name}>Rename</button>
    </form>
    {free.length > 0 && (
      <form className="field-row" onSubmit={(e) => { e.preventDefault(); if (b.connect(node, to)) onEdited(`Connected ${n.name} to ${b.nameOf(to)}`); setTo(""); }}>
        <label htmlFor="part-to">Connect to</label>
        <select id="part-to" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a part</option>{free.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button type="submit" className="box" disabled={!to}>Connect</button>
      </form>
    )}
    <div className="menu">
      {cuts.map((e) => <button key={e.key} type="button" onClick={() => { b.disconnect(e.from, e.to); onEdited(`Disconnected ${b.nameOf(e.from)} and ${b.nameOf(e.to)}`); }}>Disconnect {e.from === node ? `from ${b.nameOf(e.to)}` : `${b.nameOf(e.from)}`}</button>)}
      <button type="button" onClick={() => { b.mark("keep", `node:${node}`); onEdited(`The agent will leave ${n.name} as it is`); onClose(); }}>Leave it exactly as it is</button>
      <button type="button" onClick={() => onTrace(`node:${node}`)}>See what depends on it</button>
      <button type="button" onClick={() => onCapture(node)}>Add a screenshot</button>
      <button type="button" className="danger" onClick={() => { b.removePart(node); onEdited(`Removing ${n.name}`); onClose(); }}>Remove it</button>
    </div>
    <div className="acts"><button type="button" className="quiet" onClick={() => set({ mode: "inside" })}>Back</button></div>
  </>);
}

function Choices({ label, list, on, pick, first, disabled }) {
  return (
    <div className="choices" role="group" aria-label={label} data-tour="choices">
      {list.map((t, i) => (
        <button key={t} type="button" aria-pressed={on === t} disabled={disabled} onClick={() => pick(t)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="10" cy="10" r="8.5" />{on === t && <circle cx="10" cy="10" r="5" fill="currentColor" stroke="none" />}</svg>
          <span>{t}</span>
          {i === 0 && first && <small>{first}</small>}
        </button>
      ))}
    </div>
  );
}

function Meter({ got, of, need }) {
  const w = 350 / of;
  return (
    <svg aria-hidden="true" width="350" height="28" viewBox="0 0 350 28" className="meter">
      {Array.from({ length: of }, (_, i) => <rect key={i} x={i * w} y="4" width={w * 0.72} height="20" rx="1" fill={i < got ? "#0d2440" : "#fff"} stroke={i < got ? "#0d2440" : "#b8261a"} />)}
      {need && <path d={`M${need * w - 1} 0v28`} stroke="#0d2440" strokeWidth="2" />}
    </svg>
  );
}

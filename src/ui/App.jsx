// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Agent Whiteboard: the board, one message box and one main button. Everything the agent plans,
// asks and changes is on the board; the session (src/engine/session.js) does the talking.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Board, split } from "../engine/board.js";
import { Session } from "../engine/session.js";
import { findItems, search } from "../engine/find.js";
import { impactOf } from "../engine/impact.js";
import { logMarkdown } from "../engine/logfile.js";
import { decisionRecords, prSummary } from "../engine/report.js";
import { advance, holds, isFresh, next, startTour, stepOf } from "../engine/tour.js";
import { getAgentStatus } from "../agent/live.js";
import { Bar } from "./Bar.jsx";
import { fileName, save } from "./bits.jsx";
import { Details } from "./Details.jsx";
import { Conversation, Review } from "./Side.jsx";
import { canCapture, dropScreen, fromFile, fromTab, keepScreen, loadScreens } from "./screens.js";
import { clip, finished, lastTest, mainAction, nowLine, plural, reviewOf, STAGE } from "./show.js";
import { ROUTE, Stage } from "./Stage.jsx";
import { Start } from "./Start.jsx";
import { TourCard } from "./Tour.jsx";
const Views = lazy(() => import("./Views.jsx"));

export default function App() {
  const [, tick] = useState(0), redraw = useCallback(() => tick((v) => v + 1), []);
  const ref = useRef(null);
  const [agent, setAgent] = useState(null), [repo, setRepo] = useState("");
  const [screen, setScreen] = useState("start"); // start | board | views
  const [open, setOpen] = useState(null); // { node, lid, mode }: the pop-up on a part
  const [side, setSide] = useState(null); // { kind: "talk", at } | { kind: "review" }
  const [follow, setFollow] = useState(null), [trace, setTrace] = useState(null);
  const [said, setSaid] = useState(null); // { text, undo }: what you just did
  const [msg, setMsg] = useState("");
  const [sure, setSure] = useState(false); // New board asks once before it stops a working agent
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  const [screens, setScreens] = useState([]), [capture, setCapture] = useState(null); // { of, shot }
  const [tour, setTour] = useState(null), tourRef = useRef(null), ctxRef = useRef({});
  const counts = useRef({ answered: 0, permissions: 0, reviews: 0 });

  useEffect(() => {
    const board = new Board({ onChange: redraw });
    const s = (ref.current = new Session({ board, onChange: redraw }));
    s.onHold = (at) => holds(tourRef.current, at, ctxRef.current);
    if (import.meta.env.DEV) window.__wb = s;
    // Closing or reloading the page stops a running agent instead of leaving it waiting.
    const bye = () => s.dispose();
    window.addEventListener("pagehide", bye);
    let alive = true;
    getAgentStatus().then((a) => { if (alive) { setAgent(a); setRepo((r) => r || a.defaultRepo || ""); } });
    return () => { alive = false; window.removeEventListener("pagehide", bye); s.dispose(); };
  }, []);

  const s = ref.current, st = s?.state ?? {}, b = s?.board, m = b?.model;
  const live = !!s && s.mode !== "replay";
  const runKey = s ? (s.recording?.id ?? s.runId ?? s.mode) : null;

  // Escape works wherever the focus is.
  const escRef = useRef(null);
  useEffect(() => {
    const on = (e) => e.key === "Escape" && !e.defaultPrevented && escRef.current?.();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  // Counting the seconds while the model thinks.
  useEffect(() => {
    if (!st.thinking) return;
    const t = setInterval(redraw, 1000);
    return () => clearInterval(t);
  }, [st.thinking]);
  useEffect(() => {
    if (!runKey || screen === "start") return;
    let on = true;
    loadScreens(runKey).then((x) => on && setScreens((now) => (now.some((y) => y.run === runKey) ? now : x)));
    return () => { on = false; };
  }, [runKey, screen]);
  // The tab says when it needs you.
  const waits = !!s && live && screen !== "start" && (!!s.permission || s.awaitingApproval);
  useEffect(() => {
    document.title = `${waits ? "Needs you: " : ""}${m?.project ? `${m.project.split("·")[0].trim()}, ` : ""}Agent Whiteboard`;
  }, [waits, m?.project]);

  // What you did stays while it can be undone; anything else makes way for what the agent is doing.
  useEffect(() => {
    if (!said || said.undo) return;
    const t = setTimeout(() => setSaid(null), 5000);
    return () => clearTimeout(t);
  }, [said]);

  const focus = (sel) => setTimeout(() => !document.activeElement?.matches("input") && document.querySelector(sel)?.focus({ preventScroll: true }), 30);
  const close = useCallback(() => {
    setOpen((o) => { if (o) focus(`[data-part="${CSS.escape(o.node)}"]`); return null; });
  }, []);
  const show = (o) => { setSide(null); setTrace(null); setScreen("board"); setOpen(o); };
  const goTo = (lid) => {
    const [kind, id] = split(lid);
    if (kind === "flow") { setOpen(null); setTrace(null); setScreen("board"); return setFollow(id); }
    if (kind === "edge") return show({ node: id.split(">")[0], lid: null, mode: "inside" });
    if (kind === "add") { b.addPart(id); return did(`Added ${id}`); }
    if (kind === "file") {
      const owner = b.ownerOf(id);
      return owner ? show({ node: owner, lid: null, mode: "files" }) : review();
    }
    const node = b.homeOf(lid);
    if (node) show({ node, lid: ["decision", "question"].includes(kind) ? lid : null, mode: ["decision", "question"].includes(kind) ? null : "inside" });
  };
  const openPart = (node) => show({ node, lid: b.pinned()[node]?.[0] ?? null, mode: null });
  const nextOne = (lid) => {
    const todo = b.todo().filter((l) => l !== lid);
    if (todo[0]) goTo(todo[0]);
    else close();
  };
  const review = () => { counts.current.reviews++; setOpen(null); setSide({ kind: "review" }); };
  const did = (text, undo = true) => setSaid(text ? { text, undo } : null);

  const clear = () => { setSure(false); setOpen(null); setSide(null); setFollow(null); setTrace(null); setSaid(null); setMsg(""); setScreens([]); setCapture(null); counts.current = { answered: 0, permissions: 0, reviews: 0 }; };
  const begin = (fn) => { clear(); setScreen("board"); fn(); };
  const demo = () => begin(() => { s.player.speed = 1; s.startDemo(); });
  const home = async () => { clear(); endTour(); await s.reset(); s.mode = "demo"; setScreen("start"); };

  const answered = (edits) => { counts.current.answered += edits.filter((e) => e.kind === "answer").length; };
  const act = (key) => {
    const edits = b.diff();
    if (key === "next") return nextOne(null);
    setOpen(null);
    if (key === "approve") { answered(edits); s.approve(edits); did("Approved. The agent is building.", false); }
    if (key === "edits") { answered(edits); s.sendEdits(edits); did(`Sent ${plural(edits.length, "change")}`, false); }
    if (key === "stop") { s.stop(); did("Stopped", false); }
    if (key === "pause") { st.paused ? s.player.resume() : s.player.pause(); redraw(); }
    if (key === "fast") { s.player.speed = 12; redraw(); }
    if (key === "review") review();
    if (key === "play") s.toggleReplay();
    if (key === "end") s.seekReplay(s.replay.events.at(-1)?.t ?? 0);
    if (key === "keep") { s.keepBoard({ live: !!agent?.live }); did(agent?.live ? "Change anything, or say what’s next." : "You can change this board. Sending needs an agent set up.", false); }
    if (key === "fix") {
      const f = Object.values(m.decisions).filter((d) => d.proof === "fail" && d.state !== "rejected");
      s.sendChat(`${f.map((d) => `D${d.n} (${d.title})`).join(" and ")} failed: ${f.map((d) => d.proof_by).filter(Boolean).join("; ") || "the check didn't pass"}. Fix it and run the check again.`);
      did("Asked for a fix", false);
    }
  };
  // A message about whatever is open; an answer, when that's a question.
  const send = (text) => {
    const [kind, id] = open?.lid ? split(open.lid) : [], q = kind === "question" && m.questions[id], d = kind === "decision" && m.decisions[id];
    if (q && q.state === "open") { b.answer(id, text); return did(`${q.kind === "question" ? "Q" : "A"}${q.n}: ${clip(text, 40)}`); }
    s.sendChat(d ? `About D${d.n} (${d.title}): ${text}` : open ? `About ${b.nameOf(open.node)}: ${text}` : text);
    did("", false);
    setOpen(null);
    setSide({ kind: "talk" });
  };
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); did(what, false); } catch { did("The browser blocked copying", false); }
  };

  // ---- screenshots ----
  const take = async (of, get) => {
    try { setCapture({ of, shot: await get() }); } catch (e) { setCapture(null); if (e.name !== "NotAllowedError") did("That picture couldn’t be read", false); }
  };
  const keepShot = () => {
    const x = { id: `${Date.now()}`, run: runKey, of: capture.of, name: b.nameOf(capture.of), ...capture.shot };
    setScreens((l) => [...l, x]);
    keepScreen(x);
    setCapture(null);
    did(`Added a screenshot of ${x.name}`, false);
  };

  // ---- the tour ----
  const step = stepOf(tour), pins = s ? b.pinned() : {}, D = s ? Object.values(m.decisions) : [];
  const changed = D.find((d) => d.cause?.who === "test"), pick = D.find((d) => d.over.length > 0 && b.homeOf(`decision:${d.id}`) && !b.needsYou(`decision:${d.id}`) && pins[b.homeOf(`decision:${d.id}`)]?.length === 1) ?? D[0];
  const point = (d) => (d ? { lid: `decision:${d.id}`, node: b.homeOf(`decision:${d.id}`) } : null);
  const ctx = (ctxRef.current = s ? {
    stage: s.stage, phase: m.phase, gate: s.awaitingApproval, edits: b.diff().filter((e) => e.kind !== "answer").length,
    answered: counts.current.answered + b.diff().filter((e) => e.kind === "answer").length, permission: !!s.permission, permissions: counts.current.permissions,
    testCaused: !!changed, opened: open?.lid ? [open.lid] : [], finished: screen !== "start" && finished(s), reviews: counts.current.reviews, screen, decision: point(pick), fixed: point(changed),
  } : {});
  const setT = (t) => { tourRef.current = t; setTour(t); };
  const takeTour = () => { clear(); setT(startTour(ctx)); };
  const endTour = () => { setT(null); if (s) { s.tour = false; s.release(); if (s.player.paused && !s.permission) s.player.resume(); } };
  const nextStep = () => {
    const t = next(tour, ctx);
    if (step.enter === "demo") { setT(t); begin(() => { s.tour = true; s.player.speed = 2; s.startDemo(); }); return; }
    if (step.id === "permission" && s.permission) permit("allow");
    setT(t);
  };
  useEffect(() => {
    if (!tour || !s) return;
    const t = advance(tour, ctx);
    if (t === tour) return;
    if (isFresh(tour, t)) { if (stepOf(t).release === undefined && step?.release) s.release(); if (["choose", "approve"].includes(stepOf(t).id)) close(); }
    setT(t);
  });
  const permit = (how) => { counts.current.permissions++; s.answerPermission(how); };

  escRef.current = null;
  if (!s || screen === "start")
    return (
      <>
        <Start agent={agent} repo={repo} setRepo={setRepo} onDemo={demo} onTour={takeTour}
          onTask={(brief) => begin(() => s.startAgent({ repo: repo.trim(), brief }))}
          onMap={() => begin(() => s.startAgent({ repo: repo.trim(), brief: "", map: true }))}
          onOpenRepo={() => begin(() => s.openRepoBoard(repo.trim()))}
          onReplay={(id, instant) => begin(() => s.startReplay(id, { instant }))} />
        {tour && <TourCard tour={tour} ctx={ctx} onNext={nextStep} onEnd={endTour} />}
      </>
    );

  const name = (m.project || "New board").split("·")[0].trim(), flows = Object.values(m.flows).sort((x, y) => x.n - y.n);
  const traced = trace && impactOf(m, trace), action = mainAction(s, { msg: live ? msg : "" }), rows = side?.kind === "review" ? reviewOf(s) : null;
  const line = traced ? (traced.reach.length ? `Changing ${traced.title} could affect ${traced.reach.map((r) => b.nameOf(r.id)).join(", ")}` : `Nothing else depends on ${traced.title}`) : nowLine(s);
  const canUndo = said?.undo && b.diff().length > 0;
  const hint = !live ? "Find anything on the board" : open?.lid?.startsWith("question:") ? "Type your own answer" : open ? "Ask about this, or suggest something else" : "Ask, change or find anything";
  escRef.current = () => {
    if (s.permission || capture) return setCapture(null);
    if (open) close();
    else if (side) setSide(null);
    else if (follow || trace) { setFollow(null); setTrace(null); }
  };

  return (
    <div className="app">
      {screen === "views" ? (
        <Suspense fallback={<main className="start" aria-busy="true" />}>
          <Views s={s} name={name} screens={screens} onBack={() => setScreen("board")} />
        </Suspense>
      ) : (
        <>
          <header className="top">
            <h1>{name}</h1>
            <span className="stageword">{STAGE[m.phase] ?? (st.busy ? "Starting" : "")}</span>
            <nav aria-label="Board">
              <button type="button" className="quiet" onClick={() => (s.mode === "agent" && st.busy && !sure ? setSure(true) : home())}>{sure ? "Stop this run?" : "New board"}</button>
              <button type="button" className="quiet" aria-expanded={side?.kind === "talk"} onClick={() => { setOpen(null); setSide(side?.kind === "talk" ? null : { kind: "talk" }); }}>Conversation</button>
              <button type="button" className="quiet" data-tour="views" onClick={() => { setOpen(null); setSide(null); setScreen("views"); }}>Views and export</button>
            </nav>
          </header>
          <main className="middle">
            <div className="over">
              <div className="routes" role="group" aria-label="Follow a route">
                {flows.map((f) => (
                  <button key={f.id} type="button" aria-pressed={follow === f.id} onClick={() => { setTrace(null); setFollow(follow === f.id ? null : f.id); }}>
                    <svg aria-hidden="true" width="32" height="8" viewBox="0 0 32 8">
                      <path d="M0 4h32" stroke={ROUTE[f.n] ?? "#74849a"} strokeWidth={{ 1: 5, 2: 7 }[f.n] ?? 2.5} />
                      {f.n === 2 && <path d="M0 4h32" stroke="#f4f6f9" strokeWidth="3" />}
                    </svg>
                    {f.name}
                  </button>
                ))}
              </div>
              <div className="now" role="status">
                <span title={said?.text || line}>{said?.text || line}</span>
                {canUndo && <button type="button" className="quiet undo" onClick={() => { b.undo(); did("Undone", b.diff().length > 0); }}>Undo</button>}
                {trace && <button type="button" className="quiet undo" onClick={() => setTrace(null)}>Show everything</button>}
              </div>
            </div>
            <Stage board={b} open={open} follow={follow} trace={traced} screens={screens} onOpen={openPart} onClose={close}>
              {(at) => open && (
                <Details s={s} open={open} at={at.box ? at : null} live={live} screens={screens} onGo={setOpen} onClose={close} onNext={nextOne} onEdited={did} onSend={(t) => { s.sendChat(t); did("", false); }}
                  onTrace={(lid) => { setOpen(null); setFollow(null); setSaid(null); setTrace(lid); }} onCapture={(of) => setCapture({ of })} onDropScreen={(id) => { setScreens((l) => l.filter((x) => x.id !== id)); dropScreen(id); }} />
              )}
            </Stage>
            {!b.drawn().nodes.length && <p className="blank">{st.busy ? "The agent is reading the code. Its plan appears here." : ""}</p>}
            {side?.kind === "talk" && <Conversation s={s} at={side.at} onShow={goTo} onClose={() => setSide(null)} onLog={() => save(`${fileName(name)} log.md`, logMarkdown({ title: name, mode: s.mode, when: new Date().toLocaleString(), messages: s.transcript.messages, receipts: s.receipts(), review: finished(s) ? reviewOf(s) : null }))} />}
            {rows && <Review s={s} rows={rows} onShow={goTo} onSentence={(at) => setSide({ kind: "talk", at })} onClose={() => setSide(null)}
              onCopy={() => copy(prSummary({ model: m, changes: b.changes, commits: s.commits, lastTest: lastTest(s), review: rows }), "Copied. Paste it into your pull request.")}
              onRecords={() => save(`${fileName(name)} decisions.md`, decisionRecords(m, { date: new Date().toISOString().slice(0, 10) }))} />}
          </main>
          <Bar s={s} hint={hint} action={action} msg={msg} setMsg={setMsg} canSend={live} find={(t) => [...search(findItems(m, { changes: b.changes }), t, 6), ...(live && t.trim().length < 32 && t.trim().split(/\s+/).length < 5 ? [{ key: "add", lid: `add:${t.trim()}`, kind: "New part", label: `Add “${t.trim()}”`, sub: "to the plan" }] : [])]} onGo={goTo} onSend={send} onAct={act} />
        </>
      )}
      {s.permission && live && (
        <div className="modal">
          <section role="alertdialog" aria-modal="true" aria-label="Permission" className="popup center" data-tour="permit">
            <h2>{s.permission.tool === "Bash" ? "Can it run this command?" : `Can it use ${s.permission.tool}?`}</h2>
            <pre className="cmd" tabIndex={0}>{s.permission.detail}</pre>
            {s.permission.description && <p>{s.permission.description}</p>}
            <div className="acts">
              <button type="button" className="quiet" onClick={() => permit("deny")}>Don’t allow</button>
              {s.permission.tool === "Bash" && <button type="button" className="box" onClick={() => permit("allow-all")}>Allow all in this run</button>}
              <button type="button" className="main" autoFocus onClick={() => permit("allow")}>Allow once</button>
            </div>
          </section>
        </div>
      )}
      {capture && (
        <div className="modal" onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) take(capture.of, () => fromFile(f)); }}>
          <section role="dialog" aria-modal="true" aria-label="Add a screenshot" className="popup center">
            <h2>{capture.shot ? "Use this picture?" : `Screenshot of ${b.nameOf(capture.of)}`}</h2>
            {capture.shot ? <img className="shot" src={capture.shot.src} alt="The screenshot" /> : <p>Pick the tab where it’s running, choose an image, or paste one. It stays in this browser until you download or share it.</p>}
            <div className="acts">
              <button type="button" className="quiet" onClick={() => setCapture(null)}>Cancel</button>
              {capture.shot ? <button type="button" className="main" autoFocus onClick={keepShot}>Use it</button> : (
                <>
                  <label className="box file">Choose an image<input type="file" accept="image/*" onChange={(e) => e.target.files[0] && take(capture.of, () => fromFile(e.target.files[0]))} /></label>
                  {canCapture() && <button type="button" className="main" autoFocus onClick={() => take(capture.of, fromTab)}>Capture a tab</button>}
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {tour && <TourCard tour={tour} ctx={ctx} onNext={nextStep} onEnd={endTour} />}
    </div>
  );
}

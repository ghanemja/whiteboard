// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The first screen: say what you want, or open something to look at.
import { useEffect, useState } from "react";
import { decisionsUrl, getRepoBoard, listRecordings } from "../agent/live.js";
import { picture } from "../engine/pictures.js";
import { RepoField } from "./RepoPicker.jsx";

// Tasks that fit the sample repo (sandbox/linkshort, created by `npm run sandbox`).
const EXAMPLES = ["Count clicks per link and add GET /stats/:code", "Let links expire after a given number of days", "Support custom aliases like /launch"];
const when = (t) => (t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");

export function Start({ agent, repo, setRepo, onTask, onMap, onOpenRepo, onDemo, onTour, onReplay }) {
  const [task, setTask] = useState(""), [saved, setSaved] = useState(null), [runs, setRuns] = useState([]);
  const live = agent?.live;
  useEffect(() => { listRecordings().then(setRuns); }, []);
  useEffect(() => {
    if (!live || !repo.trim()) return setSaved(null);
    let on = true;
    const t = setTimeout(() => getRepoBoard(repo.trim()).then((b) => on && setSaved(b)).catch(() => on && setSaved(null)), 300);
    return () => { on = false; clearTimeout(t); };
  }, [live, repo]);
  if (!agent) return <main className="start" aria-busy="true" />;
  const board = saved?.saved;
  return (
    <main className="start">
      <div className="start-in">
        <div className="start-pics" aria-hidden="true">
          {["web", "api", "db", "ai"].map((k) => <span key={k} dangerouslySetInnerHTML={{ __html: picture(k, 116, 88) }} />)}
        </div>
        <h1>{live ? "What should the agent work on?" : "See what your coding agent is planning"}</h1>
        {live ? (
          <form onSubmit={(e) => { e.preventDefault(); if (task.trim()) onTask(task.trim()); }}>
            <textarea id="ask" aria-label="Your task" rows={3} value={task} autoFocus placeholder="A change, or a question about the code" onChange={(e) => setTask(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (task.trim()) onTask(task.trim()); } }} />
            <RepoField value={repo} onChange={setRepo} />
            <div className="acts">
              <button type="submit" className="main" disabled={!task.trim() || !repo.trim()}>Plan it</button>
              {board ? <button type="button" className="box" onClick={onOpenRepo}>Open this repo’s board</button> : <button type="button" className="box" disabled={!repo.trim()} onClick={onMap}>Just map the code</button>}
              <button type="button" className="quiet" onClick={onTour}>Take the tour</button>
            </div>
            {repo === agent.defaultRepo && <div className="rows-in">{EXAMPLES.map((x) => <button key={x} type="button" className="example" onClick={() => onTask(x)}>{x}</button>)}</div>}
          </form>
        ) : (
          <>
            <p>It draws its plan before it builds. You check the choices that matter, change any of them, then approve.</p>
            <div className="acts">
              <button type="button" className="main" onClick={onTour}>Take the tour</button>
              <button type="button" className="box" onClick={onDemo}>Watch the demo</button>
            </div>
            <p className="muted setup">
              To run it on your own code, copy <code>.env.example</code> to <code>.env.local</code>, add your key as <code>AGENT_KEY</code>, and restart. <a href="https://github.com/ghanemja/whiteboard#models" target="_blank" rel="noreferrer">Other agents</a>
            </p>
          </>
        )}
        {runs.length > 0 && (
          <section className="saved" aria-label="Saved boards">
            <h2>Saved boards</h2>
            <div className="rows-in">
              {runs.slice(0, 5).map((r) => (
                <div key={r.id} className="row">
                  <button type="button" className="rowlink" onClick={() => onReplay(r.id, true)}><b>{r.project || r.brief}</b><span>{when(r.startedAt)}</span></button>
                  <button type="button" className="quiet" aria-label={`Replay ${r.project || r.brief}`} onClick={() => onReplay(r.id, false)}>Replay</button>
                  <a className="quiet" href={decisionsUrl(r.id)} target="_blank" rel="noreferrer" aria-label={`Decision log of ${r.project || r.brief}`}>Log</a>
                </div>
              ))}
            </div>
          </section>
        )}
        <p className="by">janelle.builds, <a href="https://github.com/ghanemja" target="_blank" rel="noreferrer">github.com/ghanemja</a></p>
      </div>
    </main>
  );
}

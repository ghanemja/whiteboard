// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Views and export: every diagram of the plan, each openable full size, and one bar to download
// what you're looking at, or all of it.
import { useEffect, useMemo, useRef, useState } from "react";
import { decisionRows, viewsOf } from "../files/diagrams.js";
import { toImages, toPdf, toPowerPoint, toWord } from "../files/download.js";
import { toSvg } from "../files/shapes.js";
import { fileName, save } from "./bits.jsx";
import { plural } from "./show.js";

const FORMATS = [["PowerPoint", toPowerPoint], ["Word", toWord], ["PDF", toPdf], ["Image", toImages]];

export default function Views({ s, name, screens, onBack }) {
  const b = s.board, m = b.model, [at, setAt] = useState(null), [said, setSaid] = useState(""), [busy, setBusy] = useState(false), head = useRef(null);
  const views = useMemo(() => viewsOf({ model: m, tl: b.tl, screens, board: b }), [s.opLog.length, b.edits.length, b.tl, screens]);
  const one = views.find((v) => v.key === at), some = one ? [one] : views;
  useEffect(() => head.current?.focus(), [at]);
  const back = () => { const was = at; setAt(null); setSaid(""); setTimeout(() => document.querySelector(`[data-view="${was}"]`)?.focus(), 30); };
  const get = async (label, make) => {
    setBusy(true);
    setSaid(`Making the ${label === "Image" ? "image" : `${label} file`}`);
    try {
      const { blob, ext } = await make(some, name, { model: m, rows: decisionRows(m, b), chosen: (d) => b.chosen(d) });
      save(`${fileName(name)} ${one ? one.key.toLowerCase() : "plan"}.${ext}`, blob);
      setSaid("Downloaded");
    } catch (e) {
      console.error(e);
      setSaid(`That didn’t work: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    const code = one.pages.map((_, i) => `\`\`\`mermaid\n${one.mermaid(i).trimEnd()}\n\`\`\``).join("\n\n");
    try { await navigator.clipboard.writeText(`${code}\n`); setSaid("Copied. GitHub draws it where you paste it."); } catch { setSaid("The browser blocked copying"); }
  };
  return (
    <>
      <header className="top">
        <span className="h1">{name}</span>
        <span className="stageword">Views</span>
        <nav aria-label="Views">
          {one && <button type="button" className="quiet" onClick={back}>All views</button>}
          <button type="button" className="quiet" onClick={onBack}>Back to the board</button>
        </nav>
      </header>
      <main className={`views${one ? " one" : ""}`} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); one ? back() : onBack(); } }}>
        <h1 ref={head} tabIndex={-1} className="views-title">{one ? one.key : "Every view of this plan"}</h1>
        <p className="muted-big">{one ? one.about : views.length ? "Open one, or download them all." : "There’s nothing to show until the agent has drawn its plan."}</p>
        {one ? (
          <div className="sheet-one">
            {one.pages.map((p, i) => <div key={i} className="paper" role="img" aria-label={`${p.title}. ${one.about}`} dangerouslySetInnerHTML={{ __html: toSvg(p) }} />)}
          </div>
        ) : (
          <div className="sheet-grid">
            {views.map((v) => (
              <button key={v.key} type="button" className="tile" data-view={v.key} onClick={() => { setAt(v.key); setSaid(""); }}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: toSvg(v.pages[0]) }} />
                {v.key}
              </button>
            ))}
          </div>
        )}
      </main>
      {views.length > 0 && (
        <footer className="bar">
          <span className="word">{one ? `Download ${one.key.toLowerCase()} as` : `Download all ${plural(views.length, "view")} as`}</span>
          <span className="grow" role="status">{said}</span>
          {one?.mermaid && <button type="button" className="quiet" onClick={copy}>Copy for GitHub</button>}
          {FORMATS.map(([label, make]) => <button key={label} type="button" className="box" disabled={busy} onClick={() => get(label, make)}>{label}</button>)}
        </footer>
      )}
    </>
  );
}

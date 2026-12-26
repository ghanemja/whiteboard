// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// One changed file: its name and size of change, and the diff when you open it.
import { useState } from "react";

export function FileDiff({ f }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="fd">
      <button type="button" className="fd-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <code>{f.path}</code>
        <span className="add">+{f.add}</span>
        <span className="del">−{f.del}</span>
      </button>
      {open && (
        <pre className="patch" tabIndex={0}>
          {(f.patch || (f.binary ? "Binary file" : "No diff recorded")).split("\n").map((l, i) => (
            <span key={i} className={l.startsWith("@@") ? "h" : l[0] === "+" ? "a" : l[0] === "-" ? "d" : undefined}>{l || " "}</span>
          ))}
        </pre>
      )}
    </div>
  );
}

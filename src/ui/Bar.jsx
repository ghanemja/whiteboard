// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The bar along the bottom: one box to ask, change or find anything, and one main button that is
// always the next thing to do.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createHistory } from "../engine/history.js";
import { Scrubber } from "./Side.jsx";

const history = createHistory({
  load: () => JSON.parse(localStorage.getItem("wb-history") ?? "[]"),
  save: (x) => localStorage.setItem("wb-history", JSON.stringify(x)),
});

export function Bar({ s, hint, action, msg, setMsg, canSend, find, onGo, onSend, onAct }) {
  const input = useRef(null), id = useId(), [at, setAt] = useState(-1), [shut, setShut] = useState(false);
  const found = useMemo(() => (msg.trim().length > 1 && !shut ? find(msg) : []), [msg, shut]);
  useEffect(() => {
    const on = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  useEffect(() => setAt(-1), [msg]);
  const type = (t) => { setMsg(t); setShut(false); };
  const go = (item) => { setMsg(""); onGo(item.lid); };
  const send = () => {
    if (!msg.trim()) return;
    if (!canSend) return found[0] && go(found[0]);
    history.push(msg);
    onSend(msg.trim());
    setMsg("");
  };
  const key = (e) => {
    if (e.key === "ArrowDown" && found.length) { e.preventDefault(); return setAt((i) => Math.min(found.length - 1, i + 1)); }
    if (e.key === "ArrowUp" && at >= 0) { e.preventDefault(); return setAt((i) => i - 1); }
    if (e.key === "ArrowUp" && !found.length) { const t = history.up(msg); if (t != null) { e.preventDefault(); setMsg(t); setShut(true); } return; }
    if (e.key === "ArrowDown") { const t = history.down(); if (t != null) { e.preventDefault(); setMsg(t); setShut(true); } return; }
    if (e.key === "Escape" && found.length) { e.preventDefault(); return setShut(true); }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); if (at >= 0) go(found[at]); else send(); }
  };
  const { main, side } = action, replay = s.mode === "replay" && s.replay;
  return (
    <footer className="bar">
      {found.length > 0 && (
        <ul className="found" id={id} role="listbox" aria-label="On the board">
          {found.map((f, i) => (
            <li key={f.key} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); go(f); }}>
              <b>{f.label}</b><span>{f.sub}</span><small>{f.kind}</small>
            </li>
          ))}
        </ul>
      )}
      {replay && <Scrubber s={s} />}
      <input ref={input} data-say="1" type="text" role="combobox" aria-expanded={found.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        className={replay ? "short" : undefined} aria-label={canSend ? "Tell the agent, or find something" : "Find something on the board"} value={msg} placeholder={hint} onChange={(e) => type(e.target.value)} onKeyDown={key} onBlur={() => setShut(true)} onFocus={() => setShut(false)} autoComplete="off" />
      {side && <button type="button" className="quiet" onClick={() => onAct(side.key)}>{side.text}</button>}
      <button type="button" className="main" data-tour="main" disabled={main.key === "send" && !msg.trim()} onClick={() => (main.key === "send" ? send() : onAct(main.key))}>{main.text}</button>
    </footer>
  );
}

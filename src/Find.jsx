// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import { useEffect, useMemo, useRef, useState } from "react";
import { search } from "./engine/find";

// Find (⌘K): type to go to anything on the board or do anything the bars do. Empty, it lists what's
// waiting for you, then the actions with their keys, so it doubles as the list of shortcuts.
// items: findItems() entries and App's actions, each with a run().
export function FindBox({ items, onClose }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef(null);
  const input = useRef(null);
  const found = useMemo(() => (q.trim() ? search(items, q, 40) : items.filter((i) => i.first)), [items, q]);
  const cur = Math.min(at, found.length - 1);

  // Back to where the keyboard was, once it closes (unless choosing something moved it on).
  useEffect(() => {
    const was = document.activeElement;
    input.current?.focus();
    return () => {
      if (document.activeElement === document.body) was?.focus?.();
    };
  }, []);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [cur, q]);

  const go = (item) => {
    if (!item) return;
    onClose();
    item.run();
  };
  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move && found.length) setAt((cur + move + found.length) % found.length);
    else if (e.key === "Enter") go(found[cur]);
    else if (e.key === "Escape") onClose();
    else if (e.key !== "Tab") return e.stopPropagation(); // typing never reaches the board's own keys
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="find-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="find" role="dialog" aria-modal="true" aria-label="Find" onKeyDown={onKeyDown}>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
          placeholder="Find a part, decision or file, or do something…"
          role="combobox"
          aria-expanded="true"
          aria-controls="find-list"
          aria-activedescendant={found[cur] ? `find-${cur}` : undefined}
          aria-label="Find"
        />
        <ul id="find-list" role="listbox" ref={list}>
          {found.map((it, i) => (
            <li key={it.key} id={`find-${i}`} role="option" aria-selected={i === cur} onPointerMove={() => i !== cur && setAt(i)} onClick={() => go(it)}>
              <span className="find-g" aria-hidden="true">{it.glyph}</span>
              <span className="find-l">{it.label}</span>
              {it.sub && <span className="find-s">{it.sub}</span>}
              {it.keys ? <kbd>{it.keys}</kbd> : it.kind && <span className="find-k">{it.kind}</span>}
            </li>
          ))}
          {!found.length && <li className="find-none">Nothing on the board matches “{q.trim()}”.</li>}
        </ul>
      </div>
    </div>
  );
}

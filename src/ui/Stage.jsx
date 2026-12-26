// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The board: a picture for each part, straight lines for what calls what, and a label above each
// part for the decisions behind it. Open a label and the rest of the board steps back.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { layBoard, middle } from "../engine/layout.js";
import { picture, pictureOf } from "../engine/pictures.js";
import { tagCase } from "../engine/views.js";
import { headPath, roundPath } from "./path.js";
import { chipOf, clip, STATUS_WORD } from "./show.js";

export const ROUTE = { 1: "#1b5fcc", 2: "#0a7350" };
const PLAIN = "#74849a", FAINT = "#d3dbe5", GROUND = "#f4f6f9";

// Whichever fits: the room the board has.
export function useSize(ref) {
  const [size, set] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => set((s) => (s?.w === el.clientWidth && s?.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return size;
}

export function Stage({ board, open, follow, trace, screens, onOpen, onClose, children }) {
  const ref = useRef(null), size = useSize(ref);
  const { nodes, edges } = board.drawn(), flows = board.model.flows, pinned = board.pinned();
  const small = size && size.w < 720;
  const sig = JSON.stringify([size, nodes.map((n) => [n.id, n.cell]), edges.map((e) => e.key), Object.values(flows).map((f) => [f.id, f.steps.map((s) => [s.from, s.to])])]);
  const L = useMemo(() => (size && !small ? layBoard({ nodes, edges, flows }, size.w, size.h) : null), [sig]);
  const flow = follow ? flows[follow] : null;
  const onFlow = flow && new Set(flow.steps.flatMap((s) => [s.from, s.to]));
  const lit = (id) => (trace ? trace.nodes.has(id) : !onFlow || onFlow.has(id));

  const card = (n, box) => {
    const chip = chipOf(board, n, pinned[n.id]), on = open?.node === n.id, shot = screens?.find((s) => s.of === n.id);
    const status = STATUS_WORD[n.status], tech = clip(n.libs?.[0] ?? "", box?.w > 250 ? 26 : 18);
    const big = !L || L.size === "big", [pw, ph] = small ? [96, 64] : { big: [180, 112], mid: [104, 80], small: [76, 60], tiny: [56, 46] }[L.size];
    return (
      <button
        key={n.id} type="button" data-part={n.id} aria-expanded={on} tabIndex={open && !on ? -1 : 0}
        className={["part", `is-${small ? "row" : L.size}`, on && "on", !lit(n.id) && "dim", n.added && "added", n.removing && "removing", board.hl.has(`node:${n.id}`) && !open && "talked"].filter(Boolean).join(" ")}
        style={box ? { left: box.x, top: box.y - 44, width: box.w, height: box.h + 44 } : undefined}
        onClick={() => (on ? onClose() : onOpen(n.id))}
      >
        {chip ? (
          <span className={`chip ${chip.tone}`}>
            {chip.mark !== "" && <i>{chip.mark}</i>}
            <span>{chip.text}</span>
          </span>
        ) : (
          <span className="chip none" />
        )}
        <span className="card">
          {shot && big ? <img src={shot.src} alt="" width={pw} height={ph} /> : <span className="pic" dangerouslySetInnerHTML={{ __html: picture(pictureOf(n), pw, ph) }} />}
          <span className="what">
            <b>{n.name}</b>
            <small>
              {(big || !status) && tech}
              {status && <em className={`st-${n.status}`}>{big && tech ? `, ${status}` : status[0].toUpperCase() + status.slice(1)}</em>}
            </small>
          </span>
        </span>
      </button>
    );
  };

  // A click on another part goes straight to it; anywhere else closes the pop-up.
  const away = (e) => {
    const other = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest("[data-part]")).find(Boolean);
    if (other) onOpen(other.dataset.part);
    else onClose();
  };
  // Where the pop-up joins on: the label, or the card itself when it has none.
  const spot = () => {
    const box = L.cards.find((c) => c.id === open?.node), n = nodes.find((x) => x.id === open?.node);
    return box && { ...box, label: !!chipOf(board, n, pinned[n.id]) };
  };
  return (
    <div className={`stage${small ? " narrow" : ""}`} ref={ref} data-tour="board">
      {small && (
        <div className="rows">
          {nodes.map((n) => card(n))}
        </div>
      )}
      {L && (
        <div className="field" style={{ width: L.w, height: L.h }}>
          <svg className="lines" width={L.w} height={L.h} role="img" aria-label={`${nodes.length} parts, ${edges.length} connections`}>
            {[...L.lines].sort((a, b) => onNow(a) - onNow(b)).map((l) => line(l))}
          </svg>
          {(flow || trace) && labels()}
          {nodes.map((n) => card(n, L.cards.find((c) => c.id === n.id)))}
          {open && <button type="button" className="scrim" aria-label="Close and show the whole board" tabIndex={-1} onClick={away} />}
          {children?.({ box: spot(), view: size, scroll: ref })}
        </div>
      )}
      {small && open && <button type="button" className="scrim fixed" aria-label="Close and show the whole board" tabIndex={-1} onClick={onClose} />}
      {small && children?.({ box: null, view: size, scroll: ref })}
    </div>
  );

  function onNow(l) {
    if (trace) return trace.edges.has(l.key);
    return !flow || (l.flows.includes(flow.id) && (l.route === 0 || l.route === flow.n || flow.n > 2));
  }
  function line(l) {
    const on = onNow(l), hot = flow || trace, talked = board.hl.has(`edge:${l.key}`);
    const route = hot ? (on ? (trace ? 1 : flow.n === 2 ? 2 : 1) : 0) : l.route;
    const color = !on ? FAINT : route ? ROUTE[route] : talked ? ROUTE[1] : PLAIN;
    const w = !on ? 2 : route === 1 ? 5 : route === 2 ? 7 : 2.5, d = roundPath(l.pts);
    return (
      <g key={l.id} data-edge={l.key}>
        <path d={d} fill="none" stroke={color} strokeWidth={w} strokeDasharray={l.async && !route ? "8 6" : undefined} />
        {on && route === 2 && <path d={d} fill="none" stroke={GROUND} strokeWidth="3" />}
        <path d={headPath(l.pts, route ? 14 : 12, route ? 8 : 6)} fill={color} />
      </g>
    );
  }
  // Following a route: its steps in order, and how each part is reached.
  function labels() {
    if (!flow) return null;
    const byKey = {};
    flow.steps.forEach((s, i) => {
      const l = L.lines.find((x) => onNow(x) && ((x.from === s.from && x.to === s.to) || (x.from === s.to && x.to === s.from)));
      if (l) (byKey[l.id] ??= { l, steps: [] }).steps.push(i + 1);
    });
    return Object.values(byKey).map(({ l, steps }) => {
      const m = middle(l.pts), n = steps.length;
      return (
        <span key={l.id}>
          {steps.map((k, i) => {
            const off = (i - (n - 1) / 2) * 28;
            return (
              <span key={k} className="step" aria-hidden="true" style={{ left: m.x + (m.flat ? off : 0) - 12, top: m.y + (m.flat ? 0 : off) - 12, background: ROUTE[flow.n === 2 ? 2 : 1] }}>
                {k}
              </span>
            );
          })}
          {l.via && (
            <span className="via" style={m.flat ? { left: m.x - 50, top: m.y - 36 } : { left: m.x + 16, top: m.y - 10, textAlign: "left" }}>
              {tagCase(l.via)}
            </span>
          )}
        </span>
      );
    });
  }
}

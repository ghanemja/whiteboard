// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The tour's card, and the ring round what it's about. Both sit on top of the page and follow it.
import { useEffect, useState } from "react";
import { pointAt, stepOf, TOUR, waiting } from "../engine/tour.js";

export function TourCard({ tour, ctx, onNext, onEnd }) {
  const step = stepOf(tour), wait = waiting(step, ctx), sel = pointAt(tour, ctx), [box, setBox] = useState(null);
  useEffect(() => {
    let raf;
    const follow = () => {
      const el = sel && document.querySelector(sel), r = el?.getBoundingClientRect();
      setBox((b) => (!r ? null : b && Math.abs(b.x - r.x) + Math.abs(b.y - r.y) + Math.abs(b.w - r.width) + Math.abs(b.h - r.height) < 1 ? b : { x: r.x, y: r.y, w: r.width, h: r.height }));
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [sel]);
  if (!step) return null;
  return (
    <>
      {box && <span className="ring" aria-hidden="true" style={{ left: box.x - 6, top: box.y - 6, width: box.w + 12, height: box.h + 12 }} />}
      <section className={`tour${step.id === "welcome" ? " first" : ""}`} role="region" aria-label="Tour" aria-live="polite">
        <div>
          <h2>{step.title}</h2>
          <p>{wait ?? step.text}</p>
        </div>
        <div className="acts">
          <small>{tour.i + 1} of {TOUR.length}</small>
          {!step.finish && <button type="button" className="quiet" onClick={onEnd}>Leave the tour</button>}
          <button type="button" className={step.next ? "main" : "box"} onClick={step.finish ? onEnd : onNext}>{step.finish ? "Done" : step.next ? "Start" : "Skip"}</button>
        </div>
      </section>
    </>
  );
}

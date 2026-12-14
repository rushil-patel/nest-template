"use client";

import { forwardRef, useLayoutEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { PhotoCard } from "./lp";

/** Where each print lands in the pile, bottom first. */
export const PILE = [
  { dx: 0, dy: 0, rot: -3 },
  { dx: 14, dy: -12, rot: 5 },
  { dx: -16, dy: -4, rot: -9 },
  { dx: 8, dy: 10, rot: 3 },
];
export const PILE_SCALE = 0.66;
const STEP = 150;
const DROP = 460;
/** When the last print has landed, measured from the first one starting to fall. */
export const PILE_LANDED = (PILE.length - 1) * STEP + DROP;

declare global {
  interface Window {
    __nestPile?: number;
  }
}

/*
  The loading screen and the feed each draw the pile. A shared clock (window.__nestPile, set when the first
  pile appears) lets the second one carry on mid-fall instead of starting over. The inline script runs as
  the HTML streams in, before React hydrates, so the hand-off is smooth even on a slow phone.
*/
const CLOCK = `(function(){var w=window,n=performance.now();if(w.__nestPile==null)w.__nestPile=n;var s=document.getElementById("nest-pile-clock");if(!s){s=document.createElement("style");s.id="nest-pile-clock";document.head.appendChild(s)}s.textContent=":root{--pile-elapsed:"+Math.round(n-w.__nestPile)+"ms}"})()`;

/** The same clock as the inline script, for a pile drawn in the browser (no server HTML). */
function syncClock() {
  const now = performance.now();
  if (window.__nestPile == null) window.__nestPile = now;
  let tag = document.getElementById("nest-pile-clock");
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "nest-pile-clock";
    document.head.appendChild(tag);
  }
  tag.textContent = `:root{--pile-elapsed:${Math.round(now - window.__nestPile)}ms}`;
}

export function pileElapsed() {
  return window.__nestPile == null ? 0 : performance.now() - window.__nestPile;
}

export function clearPileClock() {
  delete window.__nestPile;
  document.getElementById("nest-pile-clock")?.remove();
}

const noop = () => () => {};

export const PrintPile = forwardRef<HTMLDivElement, { cards: ReactNode[]; onSkip?: () => void; bgRef?: React.Ref<HTMLDivElement> }>(function PrintPile({ cards, onSkip, bgRef }, ref) {
  // True only while hydrating server HTML, where the inline clock script has already run.
  const hydrating = useSyncExternalStore(noop, () => false, () => true);
  const [fromServer] = useState(hydrating);
  useLayoutEffect(() => {
    if (!fromServer) syncClock();
  }, [fromServer]);

  return (
    <div ref={ref} className="pile" aria-hidden onClick={onSkip}>
      <div ref={bgRef} className="pile__bg" />
      <script dangerouslySetInnerHTML={{ __html: CLOCK }} />
      {cards.map((card, i) => {
        const p = PILE[i % PILE.length];
        return (
          <div key={i} className="pile__card" data-pile={i} style={{ "--i": i, "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--rot": `${p.rot}deg` } as CSSProperties}>
            {card}
          </div>
        );
      })}
    </div>
  );
});

/** An empty print: the system's sky, sun and hill. */
export function BlankPrint({ tape = "sunny" }: { tape?: "sunny" | "sky" | "coral" | "sprout" | "bubblegum" | false }) {
  return <PhotoCard tilt="none" tape={tape} date={" "} />;
}

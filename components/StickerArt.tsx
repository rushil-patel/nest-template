"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchStickers } from "@/app/actions/social";
import { warmUp } from "./lazy";
import { parseStrokes, sketchFrame, strokePath, strokeWidth, type Stroke } from "@/lib/sketch";
import { BUILT_IN, GRID, PALETTE, TONE_HEX, isBuiltIn, type CustomSticker, type WordShape, type WordTone } from "@/lib/stickers";

/** The family sticker book, loaded once with the app so any post can draw any sticker. */
type BookValue = {
  map: Map<string, CustomSticker>;
  /** Stickers anyone can pick (not removed), oldest first. */
  live: CustomSticker[];
  add: (s: CustomSticker) => void;
  remove: (id: string) => void;
  canRemove: (s: CustomSticker) => boolean;
  /** Ask for a sticker the book hasn't got yet (made since the app loaded). */
  need: (id: string) => void;
};
const Book = createContext<BookValue>({ map: new Map(), live: [], add: () => {}, remove: () => {}, canRemove: () => false, need: () => {} });

export function StickerBook({ stickers, me, isParent, children }: { stickers: CustomSticker[]; me: string; isParent: boolean; children: ReactNode }) {
  const [added, setAdded] = useState<CustomSticker[]>([]);
  const [gone, setGone] = useState<Set<string>>(new Set());
  // Missing ids are gathered for a moment and fetched together, each one only once.
  const asked = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Every signed-in page sits inside the book, so this is where the tap-only pieces get fetched ahead.
  useEffect(warmUp, []);
  const value = useMemo<BookValue>(() => {
    const all = [...stickers, ...added.filter((a) => !stickers.some((s) => s.id === a.id))].map((s) => (gone.has(s.id) ? { ...s, removed: true } : s));
    return {
      map: new Map(all.map((s) => [s.id, s])),
      live: all.filter((s) => !s.removed),
      add: (s) => setAdded((x) => [...x, s]),
      remove: (id) => setGone((x) => new Set(x).add(id)),
      canRemove: (s) => isParent || s.created_by === me,
      need: (id) => {
        if (asked.current.has(id)) return;
        asked.current.add(id);
        pending.current.add(id);
        timer.current ??= setTimeout(() => {
          const ids = [...pending.current];
          pending.current.clear();
          timer.current = null;
          fetchStickers(ids).then((found) => found.length && setAdded((x) => [...x, ...found]), () => {});
        }, 50);
      },
    };
  }, [stickers, added, gone, me, isParent]);
  return <Book.Provider value={value}>{children}</Book.Provider>;
}

export function useStickerBook() {
  return useContext(Book);
}

/*
  Every sticker is drawn twice: first as a white silhouette with a thick rounded edge (the die-cut border),
  then in colour on top. CSS on .sk-sil (little-pages.css) overrides each shape's own fill and stroke, so one
  drawing does both; --edge is the silhouette's stroke width in the drawing's own units.
*/

/** size is the height; a wide drawing (aspect > 1) gets wider, unless box is set, where size bounds both sides. */
function Frame({ size, viewBox, edge, label, children, className = "", aspect = 1, box = false }: { size: number; viewBox: string; edge: number; label?: string; children: ReactNode; className?: string; aspect?: number; box?: boolean }) {
  const h = box && aspect > 1 ? size / aspect : size;
  return (
    <svg
      viewBox={viewBox}
      width={h * aspect}
      height={h}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`overflow-visible drop-shadow-[0_1.5px_1px_rgba(45,42,50,0.28)] ${className}`}
    >
      <g className="sk-sil" style={{ ["--edge" as string]: edge }}>
        {children}
      </g>
      {children}
    </svg>
  );
}

const BUILT_IN_ART: Record<string, ReactNode> = {
  heart: <path d="M32 55C11 42 6 30 9.5 21.5 13 13 25 11 32 20c7-9 19-7 22.5 1.5C58 30 53 42 32 55Z" fill="#ff6b4a" />,
  duck: (
    <g>
      <ellipse cx="30" cy="42" rx="20" ry="13" fill="#ffc94a" />
      <circle cx="42" cy="24" r="11" fill="#ffc94a" />
      <path d="M51 25l10 2.5-10 3.5Z" fill="#ff8a3d" stroke="#ff8a3d" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="44.5" cy="21.5" r="2" fill="#2d2a32" />
      <path d="M17 40c6 6 15 6 19 0" fill="none" stroke="#e8a92c" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  star: <path d="M32 7l7.3 15.6 17 2-12.6 11.6 3.4 16.8L32 44.6 16.9 53l3.4-16.8L7.7 24.6l17-2Z" fill="#ffc94a" stroke="#ffc94a" strokeWidth="3" strokeLinejoin="round" />,
  sun: (
    <g>
      <g stroke="#ffb020" strokeWidth="4.5" strokeLinecap="round">
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          return <line key={i} x1={32 + Math.cos(a) * 20} y1={32 + Math.sin(a) * 20} x2={32 + Math.cos(a) * 28} y2={32 + Math.sin(a) * 28} />;
        })}
      </g>
      <circle cx="32" cy="32" r="14" fill="#ffc94a" />
    </g>
  ),
  flower: (
    <g>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        return <circle key={i} cx={32 + Math.cos(a) * 13} cy={32 + Math.sin(a) * 13} r="11" fill="#ff9ec4" />;
      })}
      <circle cx="32" cy="32" r="8" fill="#ffc94a" />
    </g>
  ),
  rainbow: (
    <g fill="none" strokeWidth="6" strokeLinecap="round">
      <path d="M8 46a24 24 0 0 1 48 0" stroke="#ff6b4a" />
      <path d="M14 46a18 18 0 0 1 36 0" stroke="#ffc94a" />
      <path d="M20 46a12 12 0 0 1 24 0" stroke="#6cc8a1" />
      <path d="M26 46a6 6 0 0 1 12 0" stroke="#7cb8ff" />
    </g>
  ),
};

function burst(points = 12, outer = 30, inner = 24) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i * Math.PI) / points - Math.PI / 2;
    return `${(32 + Math.cos(a) * r).toFixed(2)},${(32 + Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
}

/** Split longer words over two lines at the space nearest the middle, so round stickers stay readable. */
function twoLines(text: string): string[] {
  if (text.length <= 7 || !text.includes(" ")) return [text];
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === " " && (best < 0 || Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2))) best = i;
  return [text.slice(0, best).trim(), text.slice(best + 1).trim()];
}

export function WordsArt({ words, tone, shape, size, label, box }: { words: string; tone: WordTone; shape: WordShape; size: number; label?: string; box?: boolean }) {
  const c = TONE_HEX[tone];
  const text = words.trim();
  const font = { fill: c.text, fontWeight: 600, textAnchor: "middle" as const, style: { fontFamily: "var(--font-hand), cursive" } };
  if (shape === "pill") {
    // Pills grow with their words, so the letters stay big.
    const fontSize = 24;
    const w = Math.min(176, Math.max(64, 26 + text.length * 11.5));
    return (
      <Frame size={size} viewBox={`0 0 ${w} 64`} aspect={w / 64} box={box} edge={6} label={label}>
        <rect x="3" y="13" width={w - 6} height="38" rx="19" fill={c.fill} />
        <text x={w / 2} y="32" dy="0.35em" fontSize={fontSize} {...font} {...(text.length > 13 ? { textLength: w - 26, lengthAdjust: "spacingAndGlyphs" } : {})}>
          {text}
        </text>
      </Frame>
    );
  }
  const lines = twoLines(text);
  const longest = Math.max(...lines.map((l) => l.length), 3);
  const fontSize = Math.min(lines.length > 1 ? 18 : 21, 100 / longest);
  return (
    <Frame size={size} viewBox="0 0 64 64" edge={6} label={label}>
      {shape === "round" && <circle cx="32" cy="32" r="29" fill={c.fill} />}
      {shape === "burst" && <polygon points={burst(12, 31, 26)} fill={c.fill} stroke={c.fill} strokeWidth="2" strokeLinejoin="round" />}
      <text x="32" y="32" fontSize={fontSize} {...font}>
        {lines.map((l, i) => (
          <tspan key={i} x="32" dy={lines.length === 1 ? "0.35em" : i === 0 ? "-0.2em" : "1em"} {...(l.length > 9 ? { textLength: 48, lengthAdjust: "spacingAndGlyphs" } : {})}>
            {l}
          </tspan>
        ))}
      </text>
    </Frame>
  );
}

/** A 16x16 grid drawn as merged runs of colour, so a full sticker is a few dozen rectangles at most. */
export function PixelArt({ px, size, label }: { px: string; size: number; label?: string }) {
  const runs: { x: number; y: number; w: number; c: number }[] = [];
  for (let y = 0; y < GRID; y++) {
    let x = 0;
    while (x < GRID) {
      const c = parseInt(px[y * GRID + x] || "0", 16);
      let w = 1;
      while (x + w < GRID && parseInt(px[y * GRID + x + w] || "0", 16) === c) w++;
      if (c > 0) runs.push({ x, y, w, c });
      x += w;
    }
  }
  return (
    <Frame size={size} viewBox={`0 0 ${GRID} ${GRID}`} edge={2.2} label={label}>
      <g shapeRendering="crispEdges">
        {runs.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={PALETTE[r.c - 1]?.hex ?? "#000"} />
        ))}
      </g>
    </Frame>
  );
}

/**
 * Freehand strokes as smooth curves. Each stroke's die-cut silhouette is its own width plus the edge
 * (--w, read by .sk-sil [data-w] in little-pages.css), so thick lines get the same border as thin ones.
 */
export function SketchArt({ strokes, size, label }: { strokes: Stroke[]; size: number; label?: string }) {
  const { viewBox, edge } = sketchFrame(strokes);
  return (
    <Frame size={size} viewBox={viewBox} edge={edge * 2} label={label}>
      {strokes.map((s, i) => {
        const w = strokeWidth(s.width);
        return (
          <path
            key={i}
            d={strokePath(s.points, s.fill)}
            data-w=""
            style={{ ["--w" as string]: w }}
            fill={s.fill ? PALETTE[s.color - 1]?.hex : "none"}
            stroke={PALETTE[s.color - 1]?.hex}
            strokeWidth={w}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </Frame>
  );
}

/** Any sticker by id: built-in, or from the family book. Unknown ids draw a plain dot. */
export function StickerArt({ id, size = 32, label, box }: { id: string; size?: number; label?: boolean; box?: boolean }) {
  const { map: book, need } = useStickerBook();
  const missing = !isBuiltIn(id) && !book.has(id);
  useEffect(() => {
    if (missing) need(id);
  }, [missing, id, need]);
  if (isBuiltIn(id)) {
    const b = BUILT_IN.find((x) => x.id === id)!;
    if ("words" in b) return <WordsArt words={b.words} tone={b.tone} shape={b.shape} size={size} box={box} label={label ? b.label : undefined} />;
    return (
      <Frame size={size} viewBox="0 0 64 64" edge={id === "rainbow" ? 14 : id === "sun" ? 12 : 7} label={label ? b.label : undefined}>
        {BUILT_IN_ART[id]}
      </Frame>
    );
  }
  const s = book.get(id);
  if (s?.kind === "pixel" && s.px) return <PixelArt px={s.px} size={size} label={label ? "A drawn sticker" : undefined} />;
  if (s?.kind === "sketch" && s.strokes) {
    const strokes = parseStrokes(s.strokes);
    if (strokes) return <SketchArt strokes={strokes} size={size} label={label ? "A drawn sticker" : undefined} />;
  }
  if (s?.kind === "words" && s.words && s.tone && s.shape) return <WordsArt words={s.words} tone={s.tone} shape={s.shape} size={size} box={box} label={label ? s.words : undefined} />;
  return (
    <Frame size={size} viewBox="0 0 64 64" edge={6}>
      <circle cx="32" cy="32" r="14" fill="#b8b2a7" />
    </Frame>
  );
}

export function stickerLabel(id: string, book: Map<string, CustomSticker>) {
  const b = BUILT_IN.find((x) => x.id === id);
  if (b) return b.label;
  const s = book.get(id);
  return s?.kind === "words" && s.words ? s.words : "Drawn sticker";
}

"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode, type RefObject } from "react";
import { createSticker, removeSticker } from "@/app/actions/social";
import { BUILT_IN, GRID, PALETTE, PER_POST, SHAPES, TONES, TONE_HEX, emptyGrid, type CustomSticker, type WordShape, type WordTone } from "@/lib/stickers";
import type { StickerCount } from "@/lib/types";
import { BRUSHES, CANVAS, MAX_LENGTH, MAX_STROKES, encodeStrokes, strokePath, strokeWidth, tidyStroke, type Pt, type Stroke } from "@/lib/sketch";
import { PixelArt, SketchArt, StickerArt, WordsArt, stickerLabel, useStickerBook } from "./StickerArt";
import { Segmented } from "./Segmented";
import { Sheet } from "./Sheet";
import { Button, ErrorLine, Field, Label } from "./ui";


/* The sticker book and maker: loaded the first time someone opens the book (see PostCard). */

/**
 * Phones (iOS Safari especially) ignore touch-action on some elements and start scrolling the sheet a few
 * points into a stroke, cancelling it. Claiming the touches directly keeps every finger on the pad drawing.
 */
function useHoldTouches(el: RefObject<Element | null>) {
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const hold = (e: Event) => e.cancelable && e.preventDefault();
    node.addEventListener("touchstart", hold, { passive: false });
    node.addEventListener("touchmove", hold, { passive: false });
    return () => {
      node.removeEventListener("touchstart", hold);
      node.removeEventListener("touchmove", hold);
    };
  }, [el]);
}

type Mode = "book" | "make";

/** The drawing pads, their tools and their colours share one column, so every row lines up with the pad. */
const PAD_WIDTH = "mx-auto w-full max-w-[320px]";
/** Six swatches a row, the first and last flush with the pad's edges, even gaps between. */
const SWATCHES = "grid grid-cols-[repeat(6,2.25rem)] justify-between gap-y-3";

/** The sticker book: built-ins and the family's own, up to three per moment, and the way into the maker. */
export function StickerSheet({ open, onClose, stickers, onToggle }: { open: boolean; onClose: () => void; stickers: StickerCount[]; onToggle: (id: string, on: boolean) => void }) {
  const [mode, setMode] = useState<Mode>("book");
  // The maker's "how it will look" preview sits in the sheet's top-right corner, and stays there while scrolling.
  const [preview, setPreview] = useState<ReactNode>(null);
  const close = () => {
    onClose();
    setTimeout(() => setMode("book"), 300);
  };
  return (
    <Sheet open={open} onClose={close} title={mode === "book" ? "Stickers" : "Make a sticker"} aside={mode === "make" ? preview : null} tape="sunny">
      {mode === "book" ? (
        <BookPage stickers={stickers} onToggle={onToggle} onMake={() => setMode("make")} />
      ) : (
        <Maker
          onBack={() => setMode("book")}
          onSaved={(s) => {
            onToggle(s.id, true);
            close();
          }}
          full={stickers.filter((s) => s.mine).length >= PER_POST}
          setPreview={setPreview}
        />
      )}
    </Sheet>
  );
}

function BookPage({ stickers, onToggle, onMake }: { stickers: StickerCount[]; onToggle: (id: string, on: boolean) => void; onMake: () => void }) {
  const book = useStickerBook();
  const [tidy, setTidy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const mine = new Set(stickers.filter((s) => s.mine).map((s) => s.id));
  const full = mine.size >= PER_POST;
  const removable = book.live.filter(book.canRemove);

  const pick = (id: string) => {
    setError(null);
    if (mine.has(id)) return onToggle(id, false);
    if (full) return setError("Three stickers each per moment. Tap one of yours to take it off.");
    onToggle(id, true);
  };

  const tile = (id: string, s?: CustomSticker) => {
    const on = mine.has(id);
    const removing = tidy && s && book.canRemove(s);
    return (
      <button
        key={id}
        onClick={() =>
          removing
            ? start(async () => {
                const r = await removeSticker(id);
                if (r.ok) book.remove(id);
                else setError(r.error);
              })
            : pick(id)
        }
        aria-pressed={removing ? undefined : on}
        aria-label={removing ? `Remove ${stickerLabel(id, book.map)} from the book` : stickerLabel(id, book.map)}
        className={`relative flex aspect-square items-center justify-center rounded-[14px] transition-[background-color,transform] active:scale-95 ${on ? "bg-coral-soft outline-2 outline-coral" : "bg-paper-raised"} ${tidy && !removing ? "opacity-40" : ""}`}
      >
        <StickerArt id={id} size={48} box />
        {removing && (
          <span className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-paper" aria-hidden>
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <p className="t-body text-ink-muted">{tidy ? "Tap a sticker to take it out of the book. Ones already on moments stay." : `Pick up to ${PER_POST}. ${mine.size ? `You've used ${mine.size}.` : ""}`}</p>
      <div className="grid grid-cols-5 gap-2">{BUILT_IN.map((b) => tile(b.id))}</div>
      {book.live.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <Label>From the family</Label>
            {removable.length > 0 && (
              <button className="t-label py-1 text-coral-ink" onClick={() => setTidy((t) => !t)}>
                {tidy ? "Done" : "Tidy up"}
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-2">{book.live.map((s) => tile(s.id, s))}</div>
        </div>
      )}
      <ErrorLine>{error}</ErrorLine>
      {!tidy && (
        <Button block onClick={onMake}>
          Make a sticker
        </Button>
      )}
    </div>
  );
}

/** Draw freehand (smoothed as you go), draw on a 16x16 grid, or put a few words on a shape. Saved to everyone's book. */
function Maker({ onBack, onSaved, full, setPreview }: { onBack: () => void; onSaved: (s: CustomSticker) => void; full: boolean; setPreview: (p: ReactNode) => void }) {
  const book = useStickerBook();
  const [kind, setKind] = useState<"sketch" | "pixel" | "words">("sketch");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [px, setPx] = useState(emptyGrid);
  const [ink, setInk] = useState(1);
  const [words, setWords] = useState("");
  const [tone, setTone] = useState<WordTone>("bubblegum");
  const [shape, setShape] = useState<WordShape>("pill");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const drawn = /[1-9a-c]/.test(px);
  const ready = kind === "sketch" ? strokes.length > 0 : kind === "pixel" ? drawn : words.trim().length > 0;

  useEffect(() => {
    const art = kind === "sketch" && strokes.length ? <SketchArt strokes={strokes} size={44} label="How your sticker will look" /> : kind === "pixel" && drawn ? <PixelArt px={px} size={40} label="How your sticker will look" /> : null;
    setPreview(art);
  }, [kind, strokes, px, drawn, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const save = () =>
    start(async () => {
      setError(null);
      const r = await createSticker(kind === "sketch" ? { kind, strokes: encodeStrokes(strokes) } : kind === "pixel" ? { kind, px } : { kind, words, tone, shape });
      if (!r.ok) return setError(r.error);
      book.add(r.sticker);
      if (full) {
        onBack();
        return;
      }
      onSaved(r.sticker);
    });

  return (
    <div className="space-y-5">
      <Segmented
        label="Kind of sticker"
        value={kind}
        onChange={setKind}
        options={[
          { value: "sketch", label: "Draw" },
          { value: "pixel", label: "Pixels" },
          { value: "words", label: "Words" },
        ]}
      />

      {kind === "sketch" ? (
        <Sketcher strokes={strokes} setStrokes={setStrokes} />
      ) : kind === "pixel" ? (
        <>
          <div className={PAD_WIDTH}>
            <div className="-mt-3 -mr-4 flex justify-end">
              <Button variant="ghost" size="sm" disabled={!drawn} onClick={() => setPx(emptyGrid())}>
                Clear
              </Button>
            </div>
            <PixelPad px={px} setPx={setPx} ink={ink} />
          </div>
          <div className={`${PAD_WIDTH} ${SWATCHES}`} role="radiogroup" aria-label="Colour">
            {PALETTE.map((p, i) => (
              <button
                key={p.name}
                role="radio"
                aria-checked={ink === i + 1}
                aria-label={p.name}
                onClick={() => setInk(i + 1)}
                className={`size-9 rounded-full border-2 ${ink === i + 1 ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : "border-edge"}`}
                style={{ background: p.hex }}
              />
            ))}
          </div>
          <div className={PAD_WIDTH}>
            <button
              role="radio"
              aria-checked={ink === 0}
              aria-label="Eraser"
              onClick={() => setInk(0)}
              className={`t-label h-9 rounded-full border-2 px-3 ${ink === 0 ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : "border-edge"}`}
            >
              Erase
            </button>
          </div>
        </>
      ) : (
        <>
          <Field label="Words" value={words} maxLength={18} onChange={(e) => setWords(e.target.value)} placeholder="Chubby cheeks!" />
          <div>
            <Label>Colour</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
              {TONES.map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={tone === t}
                  aria-label={t}
                  onClick={() => setTone(t)}
                  className={`size-9 rounded-full border-2 ${tone === t ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : "border-edge"}`}
                  style={{ background: TONE_HEX[t].fill }}
                />
              ))}
            </div>
          </div>
          <div>
            <Label>Shape</Label>
            <Segmented label="Shape" value={shape} onChange={setShape} options={SHAPES.map((s) => ({ value: s, label: s === "round" ? "Circle" : s === "pill" ? "Pill" : "Burst" }))} />
          </div>
          <div className="flex justify-center py-2">
            <WordsArt words={words.trim() || "…"} tone={tone} shape={shape} size={shape === "pill" ? 72 : 112} />
          </div>
        </>
      )}

      <p className="t-body text-ink-muted">It goes into everyone&apos;s sticker book{full ? "." : ", and onto this moment."}</p>
      <ErrorLine>{error}</ErrorLine>
      <div className="flex gap-2">
        <Button className="flex-1 justify-center" onClick={onBack}>
          Back
        </Button>
        <Button variant="primary" className="flex-1 justify-center" busy={busy} disabled={!ready} onClick={save}>
          {full ? "Save sticker" : "Save and add"}
        </Button>
      </div>
    </div>
  );
}

/** The drawing grid: press and drag to paint cells with the chosen colour (or erase). */
function PixelPad({ px, setPx, ink }: { px: string; setPx: (f: (p: string) => string) => void; ink: number }) {
  const pad = useRef<HTMLDivElement>(null);
  useHoldTouches(pad);
  const painting = useRef(false);
  const last = useRef<[number, number] | null>(null);
  const cellAt = (e: React.PointerEvent): [number, number] => {
    const r = pad.current!.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * GRID), Math.floor(((e.clientY - r.top) / r.height) * GRID)];
  };
  // Pointer events arrive in jumps on a quick stroke, so fill every cell on the line since the last one.
  const paint = (e: React.PointerEvent) => {
    const [x1, y1] = cellAt(e);
    const [x0, y0] = last.current ?? [x1, y1];
    last.current = [x1, y1];
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const c = ink.toString(16);
    setPx((p) => {
      let next = p;
      for (let k = 0; k <= steps; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / steps);
        const y = Math.round(y0 + ((y1 - y0) * k) / steps);
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        const i = y * GRID + x;
        if (next[i] !== c) next = next.slice(0, i) + c + next.slice(i + 1);
      }
      return next;
    });
  };
  const end = () => {
    painting.current = false;
    last.current = null;
  };
  return (
    <div
      ref={pad}
      role="img"
      aria-label="Drawing grid, 16 by 16"
      className="relative aspect-square w-full touch-none overflow-hidden rounded-[8px] border-2 border-edge bg-mat select-none"
      style={{
        backgroundImage: "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
        backgroundSize: `${100 / GRID}% ${100 / GRID}%`,
      }}
      onPointerDown={(e) => {
        painting.current = true;
        last.current = null;
        e.currentTarget.setPointerCapture(e.pointerId);
        paint(e);
      }}
      onPointerMove={(e) => painting.current && paint(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${GRID}, 1fr)` }}>
        {[...px].map((c, i) => (
          <span key={i} style={c === "0" ? undefined : { background: PALETTE[parseInt(c, 16) - 1].hex }} />
        ))}
      </div>
    </div>
  );
}

type Brush = { color: number; width: number; fill: boolean };

/** Freehand drawing: tools, the pad, and how the sticker will look. */
function Sketcher({ strokes, setStrokes }: { strokes: Stroke[]; setStrokes: (f: (s: Stroke[]) => Stroke[]) => void }) {
  const [brush, setBrush] = useState<Brush>({ color: 6, width: 4, fill: false });
  const [note, setNote] = useState<string | null>(null);
  const add = (points: Pt[]) =>
    setStrokes((all) => {
      if (all.length >= MAX_STROKES) {
        setNote(`That's ${MAX_STROKES} strokes, the most one sticker holds. Undo one to keep going.`);
        return all;
      }
      const next = [...all, { ...brush, points }];
      if (encodeStrokes(next).length > MAX_LENGTH) {
        setNote("That's as much drawing as one sticker holds. Undo a stroke to keep going.");
        return all;
      }
      setNote(null);
      return next;
    });
  return (
    <>
      <div className={PAD_WIDTH}>
        <div className="-mt-3 -mr-4 flex justify-end gap-1">
          <Button variant="ghost" size="sm" disabled={!strokes.length} onClick={() => (setNote(null), setStrokes((s) => s.slice(0, -1)))}>
            Undo
          </Button>
          <Button variant="ghost" size="sm" disabled={!strokes.length} onClick={() => (setNote(null), setStrokes(() => []))}>
            Clear
          </Button>
        </div>
        <SketchPad strokes={strokes} brush={brush} onStroke={add} />
        {!strokes.length && <p className="t-body mt-2 text-ink-muted">Draw anything. Wobbly lines smooth out when you lift your finger.</p>}
      </div>
      <div className={`${PAD_WIDTH} ${SWATCHES}`} role="radiogroup" aria-label="Colour">
        {PALETTE.map((p, i) => (
          <button
            key={p.name}
            role="radio"
            aria-checked={brush.color === i + 1}
            aria-label={p.name}
            onClick={() => setBrush((b) => ({ ...b, color: i + 1 }))}
            className={`size-9 rounded-full border-2 ${brush.color === i + 1 ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : "border-edge"}`}
            style={{ background: p.hex }}
          />
        ))}
      </div>
      <div className={`${PAD_WIDTH} flex flex-wrap justify-between gap-y-2`}>
        <Segmented label="Brush" value={String(brush.width)} onChange={(v) => setBrush((b) => ({ ...b, width: Number(v) }))} options={BRUSHES.map((b) => ({ value: String(b.code), label: b.label }))} />
        <Segmented
          label="Line or filled shape"
          value={brush.fill ? "fill" : "line"}
          onChange={(v) => setBrush((b) => ({ ...b, fill: v === "fill" }))}
          options={[
            { value: "line", label: "Line" },
            { value: "fill", label: "Fill" },
          ]}
        />
      </div>
      <ErrorLine>{note}</ErrorLine>
    </>
  );
}

/** The freehand pad: the stroke follows the finger as drawn, then is tidied the moment it lifts. */
function SketchPad({ strokes, brush, onStroke }: { strokes: Stroke[]; brush: Brush; onStroke: (points: Pt[]) => void }) {
  const pad = useRef<SVGSVGElement>(null);
  useHoldTouches(pad);
  const [live, setLive] = useState<Pt[] | null>(null);
  const at = (e: React.PointerEvent): Pt => {
    const r = pad.current!.getBoundingClientRect();
    const k = (v: number) => Math.max(0, Math.min(CANVAS, v));
    return [k(((e.clientX - r.left) / r.width) * CANVAS), k(((e.clientY - r.top) / r.height) * CANVAS)];
  };
  const finish = () => {
    if (live) {
      const points = tidyStroke(live, brush.fill);
      if (points.length) onStroke(points);
    }
    setLive(null);
  };
  const hex = (c: number) => PALETTE[c - 1]?.hex;
  return (
    <svg
      ref={pad}
      viewBox={`0 0 ${CANVAS} ${CANVAS}`}
      role="img"
      aria-label="Drawing pad"
      className="block aspect-square w-full touch-none rounded-[8px] border-2 border-edge bg-mat select-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setLive([at(e)]);
      }}
      onPointerMove={(e) => {
        if (!live) return;
        // Coalesced events keep a quick stroke smooth on phones that batch touch updates.
        const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
        const more = events.length ? events.map((ev) => at(ev as unknown as React.PointerEvent)) : [at(e)];
        setLive((p) => (p ? [...p, ...more] : p));
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      {strokes.map((s, i) => (
        <path key={i} d={strokePath(s.points, s.fill)} fill={s.fill ? hex(s.color) : "none"} stroke={hex(s.color)} strokeWidth={strokeWidth(s.width)} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {live && (
        <polyline
          points={live.map((p) => p.join(",")).join(" ")}
          fill={brush.fill ? hex(brush.color) : "none"}
          fillOpacity={brush.fill ? 0.5 : undefined}
          stroke={hex(brush.color)}
          strokeWidth={strokeWidth(brush.width)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { periodFor } from "@/lib/age";
import type { GalleryItem } from "@/lib/types";
import { EmptyState } from "./lp";
import { Lightbox } from "./lazy";
import { MediaImage } from "./MediaImage";
import { MomentsHeader } from "./MomentsHeader";
import { IconPlay } from "./icons";

type Section = { key: string; big: string; small: string; items: GalleryItem[] };

function countLabel(items: GalleryItem[]) {
  const clips = items.filter((m) => m.kind === "video").length;
  const photos = items.length - clips;
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
  return [part(photos, "photo"), part(clips, "clip")].filter(Boolean).join(", ");
}

/** Zoomed out: every photo and clip as tiles, one chapter per age, newest first. */
export function Gallery({ items, babyName, birth }: { items: GalleryItem[]; babyName: string; birth: string | null }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<{ section: Section; index: number } | null>(null);

  const sections = useMemo(() => {
    const out: Section[] = [];
    for (const m of items) {
      const p = periodFor(birth, m.taken_at, true);
      const last = out[out.length - 1];
      if (last?.key === p.key) last.items.push(m);
      else out.push({ ...p, items: [m] });
    }
    return out;
  }, [items, birth]);

  const onTile = useCallback((section: Section, index: number) => setOpen({ section, index }), []);
  const close = useCallback(() => setOpen(null), []);

  return (
    <main className="mx-auto max-w-md pb-24">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-paper" />
      <MomentsHeader babyName={babyName} birth={birth} view="gallery" />

      {items.length === 0 ? (
        <EmptyState title="No photos yet" body={`Every photo of ${babyName} will gather here, grouped by age.`} />
      ) : (
        // Switching in from the prints, the grid settles from slightly closer, like zooming out.
        <motion.div initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} style={{ transformOrigin: "50% 0" }}>
          {sections.map((s, si) => (
            <section key={s.key} aria-label={`${s.big} ${s.small}`} className={si > 1 ? "[contain-intrinsic-size:auto_480px] [content-visibility:auto]" : undefined}>
              <h2 className="sticky z-10 flex items-baseline justify-between gap-2 bg-paper px-4 pt-2 pb-3" style={{ top: "env(safe-area-inset-top)" }}>
                <span className="flex items-baseline gap-2">
                  <span className="t-title">{s.big}</span>
                  {s.small && <span className="t-heading text-ink-muted">{s.small}</span>}
                </span>
                <span className="t-label text-ink-muted tabular-nums">{countLabel(s.items)}</span>
              </h2>
              <ul className="grid grid-cols-3 gap-[3px] px-[3px] pb-6">
                {s.items.map((m, i) => (
                  <Tile key={m.id} m={m} section={s} index={i} onOpen={onTile} eager={si === 0 && i < 9} />
                ))}
              </ul>
            </section>
          ))}
        </motion.div>
      )}

      <AnimatePresence>
        {open && <Lightbox key={open.section.key} post={{ media: open.section.items }} index={open.index} onClose={close} linkFor={(i) => `/p/${open.section.items[i].postId}`} />}
      </AnimatePresence>
    </main>
  );
}

const Tile = memo(function Tile({ m, section, index, onOpen, eager }: { m: GalleryItem; section: Section; index: number; onOpen: (s: Section, i: number) => void; eager: boolean }) {
  return (
    <li className="relative aspect-square">
      <button onClick={() => onOpen(section, index)} className="block size-full" aria-label={m.kind === "video" ? "Play clip" : "Open photo"}>
        <MediaImage m={m} src={m.tile} layoutId={`m-${m.id}`} className="size-full rounded-[2px]" priority={eager} />
        {m.kind === "video" && (
          <span className="t-meta pointer-events-none absolute right-1.5 bottom-1.5 flex items-center gap-0.5 rounded-full bg-on-mat/60 py-0.5 pr-2 pl-1 text-mat">
            <IconPlay className="size-3.5" />
            {m.duration_s ? `0:${String(Math.round(m.duration_s)).padStart(2, "0")}` : null}
          </span>
        )}
        {m.milestone && m.position === 0 && (
          // The first photo of a milestone moment wears a small coral sticker dot.
          <span title={m.milestone} className="pointer-events-none absolute top-1.5 right-1.5 size-3 rounded-full border-2 border-mat bg-coral" />
        )}
      </button>
    </li>
  );
});

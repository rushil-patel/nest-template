"use client";

import { AnimatePresence, motion } from "motion/react";
import type { StickerCount } from "@/lib/types";
import { StickerArt, stickerLabel, useStickerBook } from "./StickerArt";

/** The stickers on a moment. Tap one to add yours (or take it off); + opens the sticker book. */
export function StickerRow({ stickers, onToggle, onOpenBook }: { stickers: StickerCount[]; onToggle: (id: string, on: boolean) => void; onOpenBook: () => void }) {
  const { map } = useStickerBook();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 py-1.5">
      <AnimatePresence initial={false} mode="popLayout">
        {stickers.map((s) => (
          <motion.button
            key={s.id}
            layout
            initial={{ scale: 0.4, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1, transition: { type: "spring", stiffness: 520, damping: 22 } }}
            exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.14 } }}
            onClick={() => onToggle(s.id, !s.mine)}
            aria-pressed={s.mine}
            aria-label={`${stickerLabel(s.id, map)}, ${s.count}${s.mine ? ", yours" : ""}`}
            className={`relative flex h-11 items-center gap-1 rounded-full px-1.5 transition-colors ${s.mine ? "bg-coral-soft" : "active:bg-kraft/50"}`}
          >
            <StickerArt id={s.id} size={34} />
            {s.count > 1 && <span className="t-label pr-1 tabular-nums">{s.count}</span>}
          </motion.button>
        ))}
      </AnimatePresence>
      <button onClick={onOpenBook} aria-label="Add a sticker" className="flex size-11 items-center justify-center rounded-full border-2 border-dashed border-edge text-ink-muted active:scale-95">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}

/** "Nani, Asha and 3 more" for the line under a moment. */
export function stickerLine(names: string[]) {
  if (!names.length) return null;
  const [a, b] = names.map((n) => (n === "You" ? "you" : n));
  if (names.length === 1) return `Stickers from ${a}`;
  if (names.length === 2) return `Stickers from ${a} and ${b}`;
  return `Stickers from ${a}, ${b} and ${names.length - 2} more`;
}


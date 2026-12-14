"use client";

import { AnimatePresence, motion } from "motion/react";
import { IconHeart } from "./icons";

/** Double-tap: a coral heart is slapped onto the print like a sticker, then lifts away. */
export function HeartBurst({ show }: { show: number }) {
  return (
    <AnimatePresence>
      {show > 0 && (
        <motion.span key={show} className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 0.55, duration: 0.2 }}>
          <span className="lp-anim-slap" style={{ ["--lp-tilt" as string]: "var(--tilt-sticker)" }}>
            <IconHeart className="size-28 text-coral drop-shadow-[0_3px_0_rgba(45,42,50,0.25)]" filled />
          </span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

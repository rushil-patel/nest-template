"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePush } from "./push";
import { IconBell } from "./icons";
import { Button } from "./ui";

/** Shown once near the top of the feed until people turn notifications on or skip it. */
export function PushNudge({ babyName, ready = true }: { babyName: string; ready?: boolean }) {
  const { status, subscribed, enable } = usePush();
  // Safe to read on first client render: the nudge only shows after usePush has checked the device.
  const [hidden, setHidden] = useState(() => typeof window === "undefined" || localStorage.getItem("nest:nudge") === "no");
  const show = ready && !hidden && !subscribed && status === "default";

  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
          <div className="mx-4 mb-8 flex items-start gap-3 rounded-[14px] bg-sunny-soft p-4 text-ink">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-mat bg-sunny text-on-color shadow-[var(--shadow-sticker)]">
              <IconBell className="size-5" filled />
            </span>
            <div className="flex-1">
              <p className="t-heading">Hear when there&apos;s something new</p>
              <p className="t-body mb-3">Get a notification when new photos of {babyName} are added.</p>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => enable().then(() => setHidden(true))}>
                  Turn on
                </Button>
                <Button size="sm" variant="ghost" onClick={() => (localStorage.setItem("nest:nudge", "no"), setHidden(true))}>
                  Skip for now
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { WashiTape } from "./lp";

// Sheets slide up over duration-place with ease-out and leave faster (duration-exit, ease-in).
const enter = { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const };
const leave = { duration: 0.2, ease: [0.55, 0, 1, 0.45] as const };
const fade = { duration: 0.12, ease: "linear" as const };

type Tone = "coral" | "sunny" | "sprout" | "sky" | "bubblegum";

/**
 * The system's Sheet: a page slid up over the scrim, held down by a strip of washi tape where other apps
 * put a grey handle. Closes on the scrim, Escape, or dragging it down by the top. Focus moves in on open
 * and back to whatever opened it on close. The bottom nav hides while it's open.
 */
export function Sheet({ open, onClose, title, aside, children, footer, tape = "coral" }: { open: boolean; onClose: () => void; title?: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; tape?: Tone }) {
  const drag = useDragControls();
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Callers often pass a new onClose on every render (e.g. while typing in the sheet). Keep the latest one in a
  // ref so the open/close setup below runs only when `open` changes; re-running it would pull focus out of the
  // field being typed in and dismiss the phone's keyboard.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const returnTo = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.sheet = "open";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      document.body.style.overflow = prev;
      delete document.body.dataset.sheet;
      window.removeEventListener("keydown", onKey);
      returnTo?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (typeof document === "undefined") return null;
  const slideIn = reduce ? { opacity: 1, transition: fade } : { y: 0, transition: enter };
  const slideOut = reduce ? { opacity: 0, transition: fade } : { y: "100%", transition: leave };
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 1 }} exit={{ opacity: 1, transition: reduce ? fade : leave }}>
          <motion.div className="absolute inset-0 bg-[var(--scrim)]" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: reduce ? fade : enter }} exit={{ opacity: 0, transition: reduce ? fade : leave }} onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-md overflow-y-auto rounded-t-[22px] border-x-2 border-t-2 border-edge bg-paper-raised pb-[calc(var(--space-6)+env(safe-area-inset-bottom))] shadow-[var(--shadow-paper)] outline-none"
            initial={reduce ? { opacity: 0 } : { y: "100%" }}
            animate={slideIn}
            exit={slideOut}
            drag={reduce ? false : "y"}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => (i.offset.y > 120 || i.velocity.y > 600) && onClose()}
          >
            {/* The tape strip doubles as the grip: drag the top of the sheet down to dismiss. */}
            <div className="sticky top-0 z-10 touch-none bg-paper-raised px-4 pt-12" onPointerDown={(e) => drag.start(e)}>
              <WashiTape color={tape} pattern="stripe" width={64} angle={-3} className="absolute top-4 left-1/2 -ml-8" />
              {title && (
                <div className="mb-4 flex min-h-11 items-center justify-between gap-3">
                  <h2 id={titleId} className="t-title">
                    {title}
                  </h2>
                  {aside}
                </div>
              )}
            </div>
            <div className="px-4">{children}</div>
            {footer && <div className="mt-6 flex flex-wrap items-center justify-end gap-3 px-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

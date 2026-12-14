"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { isIOS, isStandalone } from "./push";
import { IconShare } from "./icons";
import { Mark } from "./Mark";
import { Button } from "./ui";
import { APP_NAME } from "@/lib/brand";

/** iOS Safari can only notify from a Home Screen app, so show how to add it. Once, and dismissable. */
export function InstallCoach() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!isIOS() || isStandalone() || localStorage.getItem("nest:coach")) return;
    const t = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const close = () => (localStorage.setItem("nest:coach", "1"), setShow(false));

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ y: 12, opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
          className="pb-safe fixed inset-x-3 bottom-[80px] z-50 mx-auto max-w-md"
        >
          <div className="rounded-[14px] border-2 border-edge bg-paper-raised p-4 shadow-[var(--shadow-paper)]">
            <div className="flex gap-3">
              <div className="size-12 shrink-0 overflow-hidden rounded-[11px] border border-line">
                <Mark size={48} />
              </div>
              <div className="flex-1">
                <p className="t-heading">Add {APP_NAME} to your Home Screen</p>
                <p className="t-body text-ink-muted">
                  Tap{" "}
                  <span className="inline-flex translate-y-[3px]">
                    <IconShare className="size-[18px] text-ink" />
                  </span>{" "}
                  below, then <span className="font-semibold text-ink">Add to Home Screen</span>. It opens like an app and can send you notifications.
                </p>
              </div>
            </div>
            <Button block className="mt-4" onClick={close}>
              Got it
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Celebrate, Sticker, Tag } from "./lp";
import { Button, Label } from "./ui";
import { IconPlus } from "./icons";

export const MILESTONES = ["First smile", "First bath", "Coming home", "First outing", "Tummy time", "Meeting family", "First laugh", "Rolled over", "First tooth", "First word"];

/** Stickers hold about three words, so a milestone stays short. */
export const MILESTONE_MAX = 24;

/**
 * Pick a suggested milestone or write your own. Picking one slaps its sticker on with confetti:
 * the one moment Little Pages allows a celebration.
 */
export function MilestonePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const custom = value && !MILESTONES.includes(value) ? value : "";
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [marked, setMarked] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const pick = (v: string) => {
    onChange(v);
    if (v) setMarked((m) => m + 1);
  };

  const open = () => {
    setDraft(custom);
    setWriting(true);
    setTimeout(() => input.current?.focus(), 0);
  };

  const add = () => {
    const v = draft.replace(/\s+/g, " ").trim().slice(0, MILESTONE_MAX);
    setWriting(false);
    if (v) pick(v);
  };

  return (
    <div>
      <Label>Milestone</Label>
      <div className="flex flex-wrap gap-2">
        {MILESTONES.map((o) => (
          <Tag key={o} tone="coral" selected={o === value} onClick={() => pick(o === value ? "" : o)}>
            {o}
          </Tag>
        ))}
        {custom && !writing && (
          <Tag tone="coral" selected onClick={() => pick("")}>
            {custom}
          </Tag>
        )}
        {!writing && (
          <Tag tone="neutral" onClick={open}>
            <IconPlus className="size-4" />
            {custom ? "Change yours" : "Your own"}
          </Tag>
        )}
      </div>

      <AnimatePresence initial={false}>
        {writing && (
          <motion.form
            key="write"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
            className="overflow-hidden"
            onSubmit={(e) => (e.preventDefault(), add())}
          >
            <div className="flex items-end gap-2 pt-4">
              <label className="lp-field flex-1">
                <span className="sr-only">Your milestone</span>
                <input
                  ref={input}
                  className="lp-field__input"
                  placeholder="First swim"
                  maxLength={MILESTONE_MAX}
                  value={draft}
                  enterKeyHint="done"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setWriting(false)}
                />
              </label>
              <Button type="submit" disabled={!draft.trim()}>
                Add
              </Button>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="lp-note__hint">A few words fit on a sticker.</span>
              <Button variant="ghost" size="sm" onClick={() => setWriting(false)}>
                Not now
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {value && !writing && (
          <motion.div key="sticker" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="flex items-center gap-4 pt-6 pb-2 pl-2">
              <Celebrate trigger={marked} active={marked > 0}>
                <Sticker key={`${marked}-${value}`} color="coral" shape={value.length <= 14 ? "round" : "pill"} animate={marked > 0}>
                  {value}
                </Sticker>
              </Celebrate>
              <p className="t-body text-ink-muted" aria-live="polite">
                This sticker goes on the print.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

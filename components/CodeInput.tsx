"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";

/** One field, drawn as six cut-paper boxes. Keeps iOS code autofill and paste working. */
export function CodeInput({ value, onChange, onComplete, length = 6, shake }: { value: string; onChange: (v: string) => void; onComplete: (v: string) => void; length?: number; shake?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const digits = value.padEnd(length, " ").slice(0, length).split("");
  return (
    <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -4, 4, 0] } : undefined} transition={{ duration: 0.32 }} className="relative" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Code from your email"
        maxLength={length}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, length);
          onChange(v);
          if (v.length === length) onComplete(v);
        }}
        className="peer absolute inset-0 z-10 opacity-0"
      />
      <div className="flex justify-between gap-2 rounded-[8px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--focus)]">
        {digits.map((d, i) => {
          const active = i === Math.min(value.length, length - 1);
          return (
            <div
              key={i}
              className={`flex h-16 flex-1 items-center justify-center rounded-[8px] border-2 bg-paper-raised font-display text-[34px] font-semibold transition-[border-color,box-shadow] duration-[90ms] ${active ? "border-edge shadow-[2px_2px_0_var(--edge)]" : "border-line"}`}
            >
              {d.trim() && <span className="lp-anim-rise">{d}</span>}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

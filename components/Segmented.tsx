"use client";

import { Tag, type Tone } from "./lp";

/** A single choice, drawn as Tags. Selection adds the edge outline, never colour alone. */
export function Segmented<T extends string | number>({ value, onChange, options, tone = "neutral", label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; tone?: Tone | "neutral"; label?: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <Tag key={String(o.value)} role="radio" tone={tone} selected={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Tag>
      ))}
    </div>
  );
}

/** Pick one or none: tapping the selected Tag clears it. */
export function Chips({ value, onChange, options, tone = "neutral" }: { value: string; onChange: (v: string) => void; options: string[]; tone?: Tone | "neutral" }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Tag key={o} tone={tone} selected={o === value} onClick={() => onChange(o === value ? "" : o)}>
          {o}
        </Tag>
      ))}
    </div>
  );
}

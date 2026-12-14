import { initials } from "@/lib/people";

// Soft identity tints; text on any -soft tint is ink.
const TINTS = ["var(--coral-soft)", "var(--sunny-soft)", "var(--sprout-soft)", "var(--sky-soft)", "var(--bubblegum-soft)"];

export function Avatar({ name, src, size = 40, ring }: { name: string; src?: string | null; size?: number; ring?: boolean }) {
  const tint = TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-semibold text-ink ${ring ? "ring-2 ring-paper" : ""}`}
      style={{ width: size, height: size, background: tint, fontSize: size * 0.4 }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" draggable={false} /> : initials({ display_name: name })}
    </span>
  );
}

import type { CSSProperties } from "react";
import { WashiTape, type Tone } from "./lp";
import { longDate, untilLine, type Envelope as Env } from "@/lib/letters";

const TONES: Tone[] = ["coral", "sunny", "sprout", "sky", "bubblegum"];

/** Each letter keeps the same tape colour and tilt wherever it's shown. */
export function envelopeLook(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  h = Math.abs(h);
  return { tone: TONES[h % TONES.length], tilt: ((h >> 3) % 5) - 2 };
}

/** When it opens, in words: "Opens 6 December 2044, in 18 years", or who will open it. */
export function opensLine(e: Pick<Env, "openOn" | "openedAt" | "open">, today: string, parents: string) {
  if (e.openedAt) return `Opened ${longDate(e.openedAt.slice(0, 10))}`;
  if (!e.openOn) return `${parents} will open it when the time comes`;
  if (e.open) return `Opened ${longDate(e.openOn)}`;
  return `Opens ${longDate(e.openOn)}, ${untilLine(e.openOn, today)}`;
}

/**
 * A paper envelope with its flap taped shut. Opened ones lift the flap and show the letter's edge.
 * Purely visual: the caller wraps it in a link when the letter can be read.
 */
export function Envelope({ envelope, today, parents, animate, className = "", style }: { envelope: Env; today: string; parents: string; animate?: boolean; className?: string; style?: CSSProperties }) {
  const { tone, tilt } = envelopeLook(envelope.id);
  const open = envelope.open;
  return (
    <div className={`relative pt-4 ${animate ? "lp-anim-slap" : ""} ${className}`} style={{ ["--lp-tilt" as string]: `${tilt * 0.6}deg`, transform: animate ? undefined : `rotate(${tilt * 0.6}deg)`, ...style }}>
      {/* The letter itself, peeking out once opened. */}
      {open && <div aria-hidden className="absolute inset-x-6 top-0 h-16 rounded-t-[4px] bg-mat shadow-[var(--shadow-paper)] [background-image:repeating-linear-gradient(transparent_0_13px,var(--line)_13px_14px)]" />}
      <div className="relative aspect-[1.75] rounded-[6px] bg-[#f3e7d0] shadow-[var(--shadow-paper)]">
        {/* Side folds, drawn as two faint triangles meeting under the flap. */}
        <div aria-hidden className="absolute inset-0 bg-[#ecdcbf] [clip-path:polygon(0_100%,50%_36%,100%_100%)]" />
        <div aria-hidden className="absolute inset-0 bg-[#efe1c7] [clip-path:polygon(0_0,0_100%,46%_46%)]" />
        <div aria-hidden className="absolute inset-0 bg-[#efe1c7] [clip-path:polygon(100%_0,100%_100%,54%_46%)]" />
        {/* The flap: down and taped while sealed, folded back when opened. */}
        {!open && <div aria-hidden className="absolute inset-x-0 top-0 h-[50%] bg-[#e6d3b0] [clip-path:polygon(0_0,100%_0,50%_100%)]" />}
        {!open && (
          <span className="absolute top-[50%] left-1/2 flex -translate-x-1/2 -translate-y-1/2">
            <WashiTape color={tone} width={84} angle={tilt * 2 - 3} />
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="t-hand-lg break-words text-[#2d2a32]">{envelope.occasion}</p>
            <p className="t-label mt-1 text-[#6b6470]">From {envelope.from === "You" ? "you" : envelope.from}</p>
          </div>
        </div>
      </div>
      <p className="t-body mt-3 px-1 text-ink-muted">{opensLine(envelope, today, parents)}</p>
    </div>
  );
}

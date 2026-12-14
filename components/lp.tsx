"use client";

/*
  Little Pages components, ported from the design system's components/bundle.js
  (same class names, same props). Styles live in app/little-pages.css.
*/

import { Children, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";

export type Tone = "coral" | "sunny" | "sprout" | "sky" | "bubblegum";
type Tilt = "left" | "right" | "sticker" | "none";

const TILT: Record<Tilt, string> = { left: "var(--tilt-left)", right: "var(--tilt-right)", sticker: "var(--tilt-sticker)", none: "0deg" };
const TONES: Tone[] = ["coral", "sunny", "sprout", "sky", "bubblegum"];

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
type Vars = CSSProperties & Record<`--${string}`, string | number>;

function delayStyle(delay: number | undefined, style: Vars = {}): Vars {
  if (delay != null) {
    style.animationDelay = `${delay}ms`;
    style["--lp-delay"] = `${delay}ms`;
  }
  return style;
}

/** Translucent decorative tape. Never carries text, never a control. */
export function WashiTape({ color = "sunny", pattern = "stripe", width = 96, angle, animate, delay, className, style }: { color?: Tone; pattern?: "stripe" | "dots" | "grid" | "plain"; width?: number; angle?: number; animate?: boolean; delay?: number; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden
      className={cx("lp-tape", `lp-tape--${color}`, `lp-tape--${pattern}`, animate && "lp-anim-tape", className)}
      style={delayStyle(delay, { width, "--lp-tilt": angle != null ? `${angle}deg` : "var(--tilt-sticker)", ...style })}
    />
  );
}

/** Die-cut milestone sticker. Text in hand, ≤ 3 words. */
export function Sticker({ color = "sunny", shape = "round", tilt = "sticker", animate, delay, className, style, children }: { color?: Tone; shape?: "round" | "pill" | "burst"; tilt?: Tilt; animate?: boolean; delay?: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <span className={cx("lp-sticker", `lp-sticker--${color}`, `lp-sticker--${shape}`, animate && "lp-anim-slap", className)} style={delayStyle(delay, { "--lp-tilt": TILT[tilt], ...style })}>
      {children}
    </span>
  );
}

/** Soft pill. With onClick it becomes a toggle; selection always adds the edge outline. */
export function Tag({ tone = "neutral", selected, onClick, role, className, disabled, children }: { tone?: Tone | "neutral"; selected?: boolean; onClick?: () => void; role?: "radio"; className?: string; disabled?: boolean; children: ReactNode }) {
  const cls = cx("lp-tag", `lp-tag--${tone}`, selected && "is-selected", className);
  if (!onClick) return <span className={cls}>{children}</span>;
  const state = role === "radio" ? { role, "aria-checked": !!selected } : { "aria-pressed": !!selected };
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled} {...state}>
      {children}
    </button>
  );
}

/** The baby's age as a big numeral. Never counts up: an age is not a score. */
export function AgeCounter({ value, unit, note, suffix = true, className }: { value: number; unit: string; note?: string; suffix?: boolean; className?: string }) {
  return (
    <div className={cx("lp-age", className)}>
      <div className="lp-age__row">
        <span className="lp-age__num">{value}</span>
        <span className="lp-age__unit">
          {unit}
          {suffix ? " old" : ""}
        </span>
      </div>
      {note ? <span className="lp-age__note">{note}</span> : null}
    </div>
  );
}

/** Lined-paper text area. Body text in Figtree, never the handwriting face. */
export function NoteField({ label, hint, rows = 4, id, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string }) {
  const fid = id || `lp-note-${(label || "note").replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className={cx("lp-note", className)}>
      {label ? (
        <label className="lp-note__label" htmlFor={fid}>
          {label}
        </label>
      ) : null}
      <textarea {...rest} id={fid} rows={rows} className="lp-note__area" />
      {hint ? <span className="lp-note__hint">{hint}</span> : null}
    </div>
  );
}

/** A polaroid print taped to the page. `children` replaces the square image (Nest's photo carousel goes here). */
export function PhotoCard({ tilt = "left", tape = "sunny", tapePattern = "stripe", animate, delay, width, src, alt, caption, date, className, style, children, footer }: { tilt?: Tilt; tape?: Tone | false; tapePattern?: "stripe" | "dots" | "grid" | "plain"; animate?: boolean; delay?: number; width?: number | string; src?: string; alt?: string; caption?: ReactNode; date?: ReactNode; className?: string; style?: CSSProperties; children?: ReactNode; footer?: ReactNode }) {
  return (
    <figure className={cx("lp-photo", animate && "lp-anim-drop", className)} style={delayStyle(delay, { "--lp-tilt": TILT[tilt], width, ...style })}>
      {tape === false ? null : <WashiTape color={tape} pattern={tapePattern} width={84} className="lp-photo__tape" />}
      {children ??
        (src ? (
          <img className="lp-photo__img" src={src} alt={alt || ""} />
        ) : (
          <div className="lp-photo__img lp-photo__empty" role="img" aria-label={alt || "No photo yet"}>
            <span className="lp-photo__sun" />
            <span className="lp-photo__hill" />
          </div>
        ))}
      {caption || date ? (
        <figcaption className="lp-photo__cap">
          {caption ? <span className="lp-photo__text">{caption}</span> : null}
          {date ? <span className="lp-photo__date">{date}</span> : null}
        </figcaption>
      ) : null}
      {footer}
    </figure>
  );
}

/* Celebrate: a one-shot paper-confetti burst around its child. Change `trigger` to fire it again. */
const PIECES = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.18 : -0.12);
  const d = 58 + ((i * 37) % 30);
  return { dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d), r: ((i * 53) % 220) - 110, tone: TONES[i % 5], shape: i % 3 === 0 ? "pill" : "disc" };
});

export function Celebrate({ trigger = 0, active = true, haptic = true, className, children }: { trigger?: number; active?: boolean; haptic?: boolean; className?: string; children: ReactNode }) {
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (haptic && navigator.vibrate && (!ua || ua.isActive)) {
      try {
        navigator.vibrate([12, 40, 18]);
      } catch {}
    }
  }, [trigger, haptic]);
  return (
    <span className={cx("lp-celebrate", className)}>
      {children}
      {active ? (
        <span key={`burst-${trigger}`} className="lp-burst" aria-hidden>
          {PIECES.map((pc, i) => (
            <span key={i} className={`lp-burst__piece lp-burst__piece--${pc.shape} lp-burst__piece--${pc.tone}`} style={{ "--dx": `${pc.dx}px`, "--dy": `${pc.dy}px`, "--r": `${pc.r}deg` } as Vars} />
          ))}
        </span>
      ) : null}
    </span>
  );
}

/** Children rise in one after another, stagger-step apart, capped at 6 steps. First render only. */
export function Stagger({ as: As = "div", className, style, children }: { as?: "div" | "ul"; className?: string; style?: CSSProperties; children: ReactNode }) {
  const kids = Children.toArray(children);
  const Item = As === "ul" ? "li" : "div";
  return (
    <As className={cx("lp-stagger", className)} style={style}>
      {kids.map((child, i) => (
        <Item key={(child as { key?: string }).key ?? i} className="lp-stagger__item" style={{ "--i": Math.min(i, 6) } as Vars}>
          {child}
        </Item>
      ))}
    </As>
  );
}

/** Nest's wordmark, set the way the system sets a name with no logo. */
export function Wordmark({ children = APP_NAME, className }: { children?: string; className?: string }) {
  return (
    <span className={cx("lp-wordmark", className)}>
      <WashiTape color="coral" pattern="plain" width={30} angle={-8} />
      {children}
    </span>
  );
}

/** EmptyState — an empty slot on the page, a warm line, one way forward. The art is decorative. */
export function EmptyState({ art = "photo", title, body, action, className }: { art?: "photo" | "notes" | "milestone"; title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={`lp-empty${className ? ` ${className}` : ""}`}>
      <div className={`lp-empty__art lp-empty__art--${art}`} aria-hidden>
        {art === "photo" && (
          <>
            <span className="lp-empty__slot lp-empty__slot--a" />
            <span className="lp-empty__slot lp-empty__slot--b">
              <WashiTape color="sunny" width={56} angle={4} className="lp-empty__tape" />
            </span>
          </>
        )}
        {art === "notes" && (
          <span className="lp-empty__scrap">
            <WashiTape color="sky" pattern="dots" width={56} angle={-5} className="lp-empty__tape" />
          </span>
        )}
        {art === "milestone" && <span className="lp-empty__badge">?</span>}
      </div>
      <h3 className="lp-empty__title">{title}</h3>
      {body && <p className="lp-empty__body">{body}</p>}
      {action && <div className="lp-empty__action">{action}</div>}
    </div>
  );
}

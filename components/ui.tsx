"use client";

import { forwardRef } from "react";
import { motion } from "motion/react";

type Variant = "primary" | "secondary" | "sunny" | "ghost" | "danger";
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "sm"; block?: boolean; busy?: boolean; icon?: React.ReactNode };

/**
 * Little Pages Button: cut-paper edge and a hard offset shadow; pressing pushes it into the page.
 * primary (coral) once per screen; secondary for everything else; sunny for celebrations;
 * ghost for gentle escapes; danger is text only, for removing a memory or a person.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "secondary", size = "md", block, busy, icon, className = "", children, disabled, type = "button", ...rest }, ref) {
  const v = variant === "danger" ? "secondary lp-btn--danger" : variant;
  return (
    <button ref={ref} type={type} disabled={disabled || busy} className={`lp-btn lp-btn--${v} lp-btn--${size} relative ${block ? "lp-btn--block" : ""} ${className}`} {...rest}>
      {icon && (
        <span className={`lp-btn__icon ${busy ? "opacity-0" : ""}`} aria-hidden>
          {icon}
        </span>
      )}
      <span className={busy ? "opacity-0" : ""}>{children}</span>
      {busy && <Spinner className="absolute inset-0 m-auto" />}
    </button>
  );
});

export function Spinner({ className = "" }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={`block size-5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none ${className}`} />;
}

export const Field = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }>(function Field({ label, hint, className = "", ...rest }, ref) {
  return (
    <label className="lp-field">
      <span className="lp-field__label">{label}</span>
      <input ref={ref} className={`lp-field__input ${className}`} {...rest} />
      {hint && <span className="lp-note__hint mt-2 block">{hint}</span>}
    </label>
  );
});

/** Errors say what happened and what to do, in danger text. Never scolds. */
export function ErrorLine({ children }: { children?: string | null }) {
  return (
    <motion.p
      initial={false}
      animate={{ height: children ? "auto" : 0, opacity: children ? 1 : 0 }}
      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="t-body overflow-hidden text-danger"
      role="alert"
    >
      <span className="block pt-1">{children}</span>
    </motion.p>
  );
}

/** A form label in the system's `label` style. */
export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`t-label mb-2 block text-ink ${className}`}>{children}</span>;
}

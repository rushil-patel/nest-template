"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { sendCode, verifyCode } from "@/app/actions/auth";
import { Button, ErrorLine, Field } from "@/components/ui";
import { CodeInput } from "@/components/CodeInput";

export function LoginFlow({ notice }: { notice?: string }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(notice ?? null);
  const [shake, setShake] = useState(0);
  const [busy, start] = useTransition();

  const submitEmail = () =>
    start(async () => {
      setError(null);
      const r = await sendCode(email);
      if (r.ok) setStep("code");
      else setError(r.error);
    });

  const submitCode = (v = code) =>
    start(async () => {
      setError(null);
      const r = await verifyCode(email, v);
      if (r && !r.ok) {
        setError(r.error);
        setCode("");
        setShake((s) => s + 1);
      }
    });

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === "email" ? (
        <motion.form
          key="email"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
          onSubmit={(e) => {
            e.preventDefault();
            submitEmail();
          }}
          className="space-y-4"
        >
          <Field label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <ErrorLine>{error}</ErrorLine>
          <Button type="submit" variant="primary" block busy={busy}>
            Email me a code
          </Button>
          <p className="text-center t-body text-ink-muted">New here? Open the invite link you were sent.</p>
        </motion.form>
      ) : (
        <motion.form
          key="code"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }}
          onSubmit={(e) => {
            e.preventDefault();
            submitCode();
          }}
          className="space-y-4"
        >
          <p className="t-body text-ink-muted">
            We sent a code to <span className="font-semibold text-ink">{email}</span>.
          </p>
          <CodeInput value={code} onChange={setCode} onComplete={submitCode} shake={shake} />
          <ErrorLine>{error}</ErrorLine>
          <Button type="submit" variant="primary" block busy={busy} disabled={code.length < 6}>
            Sign in
          </Button>
          <div className="flex justify-between">
            <Button variant="ghost" size="sm" className="!px-0" onClick={() => (setStep("email"), setCode(""), setError(null))}>
              Change email
            </Button>
            <Button variant="ghost" size="sm" className="!px-0" onClick={submitEmail}>
              Send a new code
            </Button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

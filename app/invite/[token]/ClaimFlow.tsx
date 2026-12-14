"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { finishClaim, startClaim } from "@/app/actions/invites";
import { Button, ErrorLine, Field } from "@/components/ui";
import { CodeInput } from "@/components/CodeInput";

export function ClaimFlow({ token, defaultName, lockedEmail }: { token: string; defaultName: string; lockedEmail: string | null }) {
  const [step, setStep] = useState<"details" | "code">("details");
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(lockedEmail ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, start] = useTransition();

  const send = () =>
    start(async () => {
      setError(null);
      const r = await startClaim(token, name, email);
      if (r.ok) setStep("code");
      else setError(r.error);
    });

  const finish = (v = code) =>
    start(async () => {
      setError(null);
      const r = await finishClaim(token, name, email, v);
      if (r && !r.ok) {
        setError(r.error);
        setCode("");
        setShake((s) => s + 1);
      }
    });

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === "details" ? (
        <motion.form key="d" initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }} className="space-y-4" onSubmit={(e) => (e.preventDefault(), send())}>
          <Field label="Your name" autoComplete="name" placeholder="First and last name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Field
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            placeholder="you@example.com"
            value={email}
            readOnly={!!lockedEmail}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <ErrorLine>{error}</ErrorLine>
          <Button type="submit" variant="primary" block busy={busy}>
            Join
          </Button>
          <p className="text-center t-body text-ink-muted">Only people the parents invite can see anything here.</p>
        </motion.form>
      ) : (
        <motion.form key="c" initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }} className="space-y-4" onSubmit={(e) => (e.preventDefault(), finish())}>
          <p className="t-body text-ink-muted">
            Enter the code we sent to <span className="font-semibold text-ink">{email}</span>.
          </p>
          <CodeInput value={code} onChange={setCode} onComplete={finish} shake={shake} />
          <ErrorLine>{error}</ErrorLine>
          <Button type="submit" variant="primary" block busy={busy} disabled={code.length < 6}>
            Join
          </Button>
          <Button variant="ghost" block onClick={send}>
            Send a new code
          </Button>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

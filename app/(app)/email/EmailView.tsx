"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { previewFor, sendThisWeek, skipThisWeek } from "@/app/actions/digest";
import { IconBack } from "@/components/icons";
import { Sheet } from "@/components/Sheet";
import { Button, ErrorLine } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";

type Letter = { id: string; name: string; moments: string[] };
export type DraftState =
  | { kind: "none" }
  | { kind: "ready"; weekOf: string; letters: Letter[] }
  | { kind: "sent"; at: string; by: string; count: number; failed: number }
  | { kind: "skipped"; at: string; by: string }
  | { kind: "lapsed"; days: number };

const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-US", { weekday: "long" })} at ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};
const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

export function EmailView({ state }: { state: DraftState }) {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-md pb-28">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center gap-1 px-2">
          <button onClick={() => (history.length > 1 ? router.back() : router.push("/me"))} className="flex size-12 items-center justify-center rounded-[14px]" aria-label="Back">
            <IconBack className="size-6" />
          </button>
          <h1 className="t-heading">This week&apos;s email</h1>
        </div>
      </header>

      <section className="px-4 pt-6">
        {state.kind === "ready" ? (
          <Ready weekOf={state.weekOf} letters={state.letters} />
        ) : (
          <p className="t-body-lg">
            {state.kind === "none" && `On Sunday morning ${APP_NAME} gets the week's email ready and lets you both know. Nothing goes out until one of you sends it.`}
            {state.kind === "sent" && `Sent by ${state.by} on ${when(state.at)} to ${people(state.count)}.${state.failed ? ` ${people(state.failed)} couldn't be reached.` : ""}`}
            {state.kind === "skipped" && `${state.by} skipped this week's email on ${when(state.at)}.`}
            {state.kind === "lapsed" && `This week's email wasn't sent. A draft stays open for ${state.days} days, so old moments don't arrive mid-week. Next Sunday's will be ready as usual.`}
          </p>
        )}
        <p className="t-body mt-6 text-ink-muted">Each person only gets moments they can see and haven&apos;t looked at yet. Anyone can turn it off from their You page or the link in the email.</p>
      </section>
    </main>
  );
}

function Ready({ weekOf, letters }: { weekOf: string; letters: Letter[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const [skipping, startSkip] = useTransition();
  const [preview, setPreview] = useState<{ name: string; html: string | null } | null>(null);

  if (!letters.length) {
    return <p className="t-body-lg">Everyone&apos;s caught up this week, so there&apos;s nothing to send.</p>;
  }

  const open = (l: Letter) => {
    setPreview({ name: l.name, html: null });
    previewFor(l.id).then((html) => setPreview({ name: l.name, html: html ?? "" }));
  };
  const send = () =>
    startSend(async () => {
      const r = await sendThisWeek(weekOf);
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  const skip = () =>
    startSkip(async () => {
      const r = await skipThisWeek(weekOf);
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  return (
    <>
      <p className="t-body-lg">
        Ready for {people(letters.length)}. Tap a name to see their email exactly as it will arrive.
      </p>
      <ul className="mt-4 divide-y-2 divide-line rounded-[14px] border-2 border-line bg-paper-raised">
        {letters.map((l) => (
          <li key={l.id}>
            <button onClick={() => open(l)} className="flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left active:bg-kraft/40">
              <span className="t-label">{l.name}</span>
              <span className="t-body line-clamp-1 text-ink-muted">{l.moments.join(", ")}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="t-body mt-3 text-ink-muted">Anyone who catches up in the app before you send is left out.</p>

      <div className="mt-6 space-y-3">
        {confirm ? (
          <div className="rounded-[14px] border-2 border-edge bg-paper-raised p-4">
            <p className="t-body-lg">Email {people(letters.length)} now? This can&apos;t be undone.</p>
            <div className="mt-3 flex gap-3">
              <Button variant="primary" busy={sending} onClick={send} className="flex-1 justify-center">
                Send now
              </Button>
              <Button onClick={() => setConfirm(false)} disabled={sending}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="primary" block onClick={() => setConfirm(true)}>
            Send to {people(letters.length)}
          </Button>
        )}
        {!confirm && (
          <Button block busy={skipping} onClick={skip}>
            Skip this week
          </Button>
        )}
        <ErrorLine>{error}</ErrorLine>
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)} title={preview ? `${preview.name}'s email` : undefined} tape="sky">
        {preview?.html ? (
          <iframe title={`${preview.name}'s email`} srcDoc={preview.html} sandbox="allow-same-origin" className="h-[65dvh] w-full rounded-[8px] border-2 border-line bg-[#fbf6ec]" />
        ) : preview?.html === "" ? (
          <p className="t-body">{preview.name} has caught up since this was prepared, so they won&apos;t get one.</p>
        ) : (
          <div className="h-[65dvh] animate-pulse rounded-[8px] bg-kraft" />
        )}
      </Sheet>
    </>
  );
}

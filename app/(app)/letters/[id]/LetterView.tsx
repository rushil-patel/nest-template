"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteLetter, unsealLetter } from "@/app/actions/letters";
import { BackButton } from "@/components/BackButton";
import { Envelope, opensLine } from "@/components/Envelope";
import { Button, ErrorLine } from "@/components/ui";
import { longDate, type Envelope as Env, type Letter } from "@/lib/letters";

export function LetterView({ envelope, letter, today, parents, name, isParent }: { envelope: Env; letter: Letter | null; today: string; parents: string; name: string; isParent: boolean }) {
  const router = useRouter();
  // Parents can read a sealed letter early, but only after saying so: it was written to be opened later.
  const [peek, setPeek] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const showLetter = !!letter && (letter.open || letter.mine || peek);
  const undated = !envelope.openOn;
  const canUnseal = isParent && undated && !envelope.open;
  const canRemove = !!letter && (letter.mine ? !letter.open : isParent);

  const unseal = () =>
    start(async () => {
      setError(null);
      const r = await unsealLetter(envelope.id);
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  const remove = () =>
    start(async () => {
      setError(null);
      const r = await deleteLetter(envelope.id);
      if (!r.ok) return setError(r.error);
      router.replace("/letters");
    });

  return (
    <main className="mx-auto max-w-md pb-28">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center gap-1 px-2">
          <BackButton fallback="/letters" />
          <h1 className="t-heading min-w-0 truncate">{envelope.occasion}</h1>
        </div>
      </header>

      {!showLetter ? (
        <section className="px-4 pt-8">
          <Envelope envelope={envelope} today={today} parents={parents} />
          {letter && !letter.open && isParent && (
            <div className="mt-8 space-y-4">
              {canUnseal ? (
                <>
                  <p className="t-body-lg">{envelope.from === "You" ? "You" : envelope.from} left this for the two of you to open when the time comes.</p>
                  <Button variant="primary" block busy={busy} onClick={unseal}>
                    Open it now
                  </Button>
                  <p className="t-body text-ink-muted">Everyone will see it as opened.</p>
                </>
              ) : (
                <>
                  <p className="t-body-lg">
                    {envelope.from} wrote this for {name} to open on {longDate(envelope.openOn!)}. You can read it now; it stays sealed for {name}.
                  </p>
                  <Button block onClick={() => setPeek(true)}>
                    Read it now
                  </Button>
                </>
              )}
            </div>
          )}
          {!letter && <p className="t-body-lg mt-8">Only {parents.replace(" and ", ", ")} and the person who wrote it can read a letter before it opens.</p>}
        </section>
      ) : (
        <section className="lp-anim-rise px-4 pt-8">
          {!letter!.open && <p className="t-body mb-4 text-ink-muted">{opensLine(envelope, today, parents)}. Still sealed for {name}.</p>}
          <article className="rounded-[6px] bg-mat px-5 pt-6 pb-8 text-[#2d2a32] shadow-[var(--shadow-paper)]" style={{ transform: "rotate(-0.6deg)" }}>
            {letter!.audio && (
              <div className="mb-5">
                <audio controls preload="metadata" className="w-full">
                  <source src={letter!.audio} type={letter!.audioType ?? undefined} />
                </audio>
              </div>
            )}
            {letter!.body && <p className="selectable t-hand whitespace-pre-line leading-[32px] [background-image:repeating-linear-gradient(transparent_0_31px,#e4d9c6_31px_32px)]">{letter!.body}</p>}
            <p className="t-hand mt-6 text-right">
              {envelope.from === "You" ? "Written" : `${envelope.from},`} {longDate(envelope.createdAt.slice(0, 10))}
            </p>
          </article>
        </section>
      )}

      <section className="mt-10 space-y-3 px-4">
        <ErrorLine>{error}</ErrorLine>
        {showLetter && canUnseal && (
          <Button variant="primary" block busy={busy} onClick={unseal}>
            Mark as opened
          </Button>
        )}
        {letter?.mine && !letter.open && (
          <Link href={`/letters/${envelope.id}/edit`} className="lp-btn lp-btn--secondary lp-btn--md lp-btn--block">
            Change it
          </Link>
        )}
        {canRemove &&
          (confirmRemove ? (
            <div className="rounded-[14px] border-2 border-line bg-paper-raised p-4">
              <p className="t-body">{letter!.mine ? "Take this letter back? It's gone for good, voice note too." : `Remove this letter from ${envelope.from}? It's gone for good.`}</p>
              <div className="mt-3 flex gap-2">
                <Button className="flex-1 justify-center" onClick={() => setConfirmRemove(false)}>
                  Keep it
                </Button>
                <Button variant="danger" className="flex-1 justify-center" busy={busy} onClick={remove}>
                  {letter!.mine ? "Take it back" : "Remove"}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" block onClick={() => setConfirmRemove(true)}>
              {letter!.mine ? "Take it back" : "Remove letter"}
            </Button>
          ))}
      </section>
    </main>
  );
}

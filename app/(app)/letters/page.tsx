import type { Metadata } from "next";
import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { loadSettings } from "@/lib/feed";
import { loadEnvelopes, parentsLine } from "@/lib/letterStore";
import { Envelope } from "@/components/Envelope";
import { EmptyState } from "@/components/lp";
import { BackButton } from "@/components/BackButton";

export const metadata: Metadata = { title: "Letters" };

export default async function LettersPage({ searchParams }: { searchParams: Promise<{ sealed?: string }> }) {
  const me = await requireMe();
  const isParent = me.role === "parent";
  const [{ envelopes, today }, settings, parents, { sealed }] = await Promise.all([loadEnvelopes(me.id), loadSettings(), parentsLine(isParent), searchParams]);
  const name = settings.baby_name;
  // Soonest first; undated ones (waiting for the parents) after the dated ones.
  const waiting = envelopes.filter((e) => !e.open).sort((a, b) => (a.openOn ?? "9999").localeCompare(b.openOn ?? "9999") || a.createdAt.localeCompare(b.createdAt));
  const opened = envelopes.filter((e) => e.open).sort((a, b) => (b.openedAt ?? b.openOn ?? "").localeCompare(a.openedAt ?? a.openOn ?? ""));

  const card = (e: (typeof envelopes)[number]) => {
    const env = <Envelope envelope={e} today={today} parents={parents} animate={e.id === sealed} />;
    return (
      <li key={e.id}>
        {e.readable ? (
          <Link href={`/letters/${e.id}`} className="block rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4" aria-label={`${e.occasion}, from ${e.from === "You" ? "you" : e.from}`}>
            {env}
          </Link>
        ) : (
          env
        )}
      </li>
    );
  };

  return (
    <main className="mx-auto max-w-md overflow-x-clip pb-28">
      <header className="pt-safe sticky top-0 z-20 border-b-2 border-edge bg-paper">
        <div className="flex h-16 items-center gap-1 px-2">
          <BackButton fallback="/" />
          <h1 className="t-heading">Letters to {name}</h1>
        </div>
      </header>

      <section className="px-4 pt-6">
        <p className="t-body-lg">Write something for {name} to read when they&apos;re older. It stays sealed until the day you pick.</p>
        <p className="t-body mt-2 text-ink-muted">
          {isParent ? "Only the writer and you two can read a letter before it opens." : `Only you, ${parents} can read your letter before it opens.`}
        </p>
        <Link href="/letters/new" className="lp-btn lp-btn--primary lp-btn--md lp-btn--block mt-5">
          Write a letter
        </Link>
      </section>

      {envelopes.length === 0 ? (
        <EmptyState className="mt-10" art="notes" title="No letters yet" body={`The first letter ${name} opens could be yours.`} />
      ) : (
        <>
          {waiting.length > 0 && (
            <section className="mt-10 px-4">
              <h2 className="t-heading mb-4">Sealed</h2>
              <ul className="space-y-8">{waiting.map(card)}</ul>
            </section>
          )}
          {opened.length > 0 && (
            <section className="mt-12 px-4">
              <h2 className="t-heading mb-4">Opened</h2>
              <ul className="space-y-8">{opened.map(card)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

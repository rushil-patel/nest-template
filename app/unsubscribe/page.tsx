import type { Metadata } from "next";
import Link from "next/link";
import { checkUnsubscribe } from "@/lib/digest";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Sunday email" };

/**
 * Where "Stop these emails" lands. It asks first, rather than unsubscribing on the visit, because some email
 * apps open links on their own to check them.
 */
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ u?: string; t?: string; done?: string }> }) {
  const { u = "", t = "", done } = await searchParams;
  const valid = checkUnsubscribe(u, t);
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 pb-16">
      {done ? (
        <>
          <h1 className="t-title">You won&apos;t get the Sunday email</h1>
          <p className="t-body-lg">You can turn it back on any time from the You page in {APP_NAME}.</p>
          <Link href="/" className="t-label text-coral-ink">
            Open {APP_NAME}
          </Link>
        </>
      ) : valid ? (
        <>
          <h1 className="t-title">Stop the Sunday email?</h1>
          <p className="t-body-lg">You&apos;ll still see everything in {APP_NAME}. You can turn it back on from the You page.</p>
          <form method="post" action={`/api/unsubscribe?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}&from=page`}>
            <button type="submit" className="t-label h-12 w-full rounded-full border-2 border-edge bg-coral px-6 text-ink">
              Stop the Sunday email
            </button>
          </form>
        </>
      ) : (
        <>
          <h1 className="t-title">This link doesn&apos;t work</h1>
          <p className="t-body-lg">Turn the Sunday email off from the You page in {APP_NAME} instead.</p>
          <Link href="/me" className="t-label text-coral-ink">
            Go to the You page
          </Link>
        </>
      )}
    </main>
  );
}

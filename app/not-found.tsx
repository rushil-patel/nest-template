import Link from "next/link";

export default function NotFound() {
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col justify-end px-4 pb-32">
      <h1 className="t-display-lg mb-3">Not here</h1>
      <p className="t-body-lg mb-8 max-w-[30ch] text-ink-muted">This moment was removed, or it&apos;s shared with a smaller circle.</p>
      <Link href="/" className="lp-btn lp-btn--secondary lp-btn--md w-fit">
        Back to moments
      </Link>
    </main>
  );
}

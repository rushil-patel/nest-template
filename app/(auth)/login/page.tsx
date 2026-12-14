import type { Metadata } from "next";
import { Wordmark } from "@/components/lp";
import { LoginFlow } from "./LoginFlow";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col px-4">
      <div className="mt-10">
        <Wordmark />
      </div>
      <div className="flex flex-1 flex-col justify-end pb-10">
        <h1 className="t-display-xl mb-3">Welcome back</h1>
        <p className="t-body-lg mb-8 max-w-[30ch] text-ink-muted">Sign in with the email you were invited with. We&apos;ll send you a 6-digit code.</p>
        <LoginFlow notice={reason === "no-access" ? "This email doesn't have access right now. If that seems wrong, ask the parents for a new invite link." : undefined} />
      </div>
    </main>
  );
}

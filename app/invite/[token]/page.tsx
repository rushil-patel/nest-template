import type { Metadata } from "next";
import { findInvite } from "@/lib/invites";
import { createAdmin } from "@/lib/supabase/admin";
import { callName } from "@/lib/people";
import { Wordmark } from "@/components/lp";
import { ClaimFlow } from "./ClaimFlow";

export const metadata: Metadata = { title: "You're invited" };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await findInvite(token);

  if (!invite) {
    return (
      <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col justify-end px-4 pb-16">
        <h1 className="t-display-lg mb-3">This link has expired</h1>
        <p className="t-body-lg text-ink-muted">Invite links work once and last a week. Ask whoever sent it for a new one.</p>
      </main>
    );
  }

  const admin = createAdmin();
  const [{ data: settings }, { data: parents }] = await Promise.all([
    admin.from("app_settings").select("baby_name").eq("id", 1).maybeSingle(),
    admin.from("profiles").select("display_name, nickname").eq("role", "parent").is("removed_at", null).order("created_at"),
  ]);
  const baby = settings?.baby_name ?? "the baby";
  const from = (parents ?? []).map(callName).join(" & ") || "The parents";
  const rel = invite.relationship && /friend/i.test(invite.relationship) ? invite.relationship.toLowerCase() : invite.relationship;
  const as = invite.nickname || (rel ? `${baby}'s ${rel}` : null);

  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col px-4">
      <div className="mt-10">
        <Wordmark />
      </div>
      <div className="flex flex-1 flex-col justify-end pb-10">
        <p className="t-body-lg mb-3 text-ink-muted">{from} invited you{as ? ` as ${as}` : ""}</p>
        <h1 className="t-display-xl mb-8">Meet {baby}</h1>
        <ClaimFlow token={token} defaultName={invite.display_name ?? ""} lockedEmail={invite.email ?? null} />
      </div>
    </main>
  );
}

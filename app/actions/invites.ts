"use server";

import { randomBytes } from "node:crypto";
import { findInvite, hashToken as hash } from "@/lib/invites";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { deleteObjects } from "@/lib/media";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdmin } from "@/lib/supabase/admin";
import { parentActor } from "@/lib/auth";
import type { Circle } from "@/lib/types";
import type { Result } from "./auth";

const CIRCLES: Circle[] = ["family", "close", "friends"];

export type InviteInput = {
  display_name?: string;
  nickname?: string;
  email?: string;
  relationship?: string;
  circle: Circle;
  side_of?: string | null;
  can_share?: boolean;
};

function clean(s: string | undefined, max: number) {
  const v = s?.trim();
  return v ? v.slice(0, max) : null;
}

export async function createInvite(input: InviteInput): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const me = await parentActor();
  if (!CIRCLES.includes(input.circle)) return { ok: false, error: "Pick a circle." };
  const token = randomBytes(24).toString("base64url");
  const supabase = await createClient();
  const { error } = await supabase.from("invites").insert({
    token_hash: hash(token),
    created_by: me.id,
    display_name: clean(input.display_name, 60),
    nickname: clean(input.nickname, 40),
    email: clean(input.email, 200)?.toLowerCase() ?? null,
    relationship: clean(input.relationship, 40),
    circle: input.circle,
    side_of: input.side_of || null,
    can_share: !!input.can_share,
  });
  if (error) return { ok: false, error: "The invite wasn't saved. Try again." };
  revalidatePath("/people");
  return { ok: true, url: `${process.env.NEXT_PUBLIC_APP_URL}/invite/${token}` };
}

export async function revokeInvite(id: string): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  await supabase.from("invites").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/people");
  return { ok: true };
}

/**
 * A fresh link for an invite that hasn't been used (only a hash of the old one is kept, so it can't be shown
 * again). The old link stops working and the new one lasts another 7 days.
 */
export async function renewInvite(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  await parentActor();
  const token = randomBytes(24).toString("base64url");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invites")
    .update({ token_hash: hash(token), expires_at: new Date(Date.now() + 7 * 864e5).toISOString() })
    .eq("id", id)
    .is("claimed_at", null)
    .is("revoked_at", null)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "That invite was already used or cancelled." };
  revalidatePath("/people");
  return { ok: true, url: `${process.env.NEXT_PUBLIC_APP_URL}/invite/${token}` };
}

export async function startClaim(token: string, name: string, email: string): Promise<Result> {
  const invite = await findInvite(token);
  if (!invite) return { ok: false, error: "This invite has expired or was already used. Ask for a new link." };
  email = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a full email address." };
  if (invite.email && invite.email !== email) return { ok: false, error: `Use the email this invite was sent to.` };
  if (!name.trim()) return { ok: false, error: "Add your name so everyone knows who you are." };

  const admin = createAdmin();
  const { error: createErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (createErr && createErr.code !== "email_exists") return { ok: false, error: "Couldn't set up your account. Try again." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) return { ok: false, error: error.status === 429 ? "Too many codes requested. Wait a minute." : "Couldn't send the code. Try again." };
  return { ok: true };
}

export async function finishClaim(token: string, name: string, email: string, code: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  if (error || !data.user) return { ok: false, error: "That code didn't work. Check the latest email, or send a new code." };
  const uid = data.user.id;

  const admin = createAdmin();
  const { data: existing } = await admin.from("profiles").select("id, removed_at").eq("id", uid).maybeSingle();
  if (existing?.removed_at) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account no longer has access." };
  }

  // Claim atomically: the update only matches while the invite is still open.
  const { data: claimed } = await admin
    .from("invites")
    .update({ claimed_at: new Date().toISOString() })
    .eq("token_hash", hash(token))
    .is("claimed_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("*")
    .maybeSingle();

  if (!claimed) {
    if (existing) redirect("/");
    await supabase.auth.signOut();
    return { ok: false, error: "This invite has expired or was already used. Ask for a new link." };
  }

  if (!existing) {
    const { error: pErr } = await admin.from("profiles").insert({
      id: uid,
      display_name: name.trim().slice(0, 60),
      nickname: claimed.nickname,
      relationship: claimed.relationship,
      circle: claimed.circle,
      side_of: claimed.side_of,
      can_share: !!claimed.can_share,
    });
    if (pErr) return { ok: false, error: "Couldn't finish setting up. Open the invite link again." };
  }
  await admin.from("invites").update({ claimed_by: uid }).eq("id", claimed.id);
  redirect("/?welcome=1");
}

export async function updatePerson(
  id: string,
  patch: { display_name?: string; circle?: Circle; relationship?: string; nickname?: string; side_of?: string | null; can_share?: boolean },
): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      ...(patch.display_name?.trim() ? { display_name: clean(patch.display_name, 60) } : {}),
      ...(patch.circle && CIRCLES.includes(patch.circle) ? { circle: patch.circle } : {}),
      ...(patch.relationship !== undefined ? { relationship: clean(patch.relationship, 40) } : {}),
      ...(patch.nickname !== undefined ? { nickname: clean(patch.nickname, 40) } : {}),
      ...(patch.side_of !== undefined ? { side_of: patch.side_of || null } : {}),
      ...(patch.can_share !== undefined ? { can_share: !!patch.can_share } : {}),
    })
    .eq("id", id);
  if (error) return { ok: false, error: "Changes weren't saved." };
  revalidatePath("/people");
  return { ok: true };
}

/** Removes access at once: RLS sees them as rank 0, their sign-in is banned and their devices stop getting pushes. */
export async function removePerson(id: string): Promise<Result> {
  const me = await parentActor();
  if (id === me.id) return { ok: false, error: "You can't remove yourself." };
  const admin = createAdmin();
  const { data: target } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
  if (target?.role === "parent") return { ok: false, error: "Parents can't be removed here." };
  await admin.from("profiles").update({ removed_at: new Date().toISOString() }).eq("id", id);
  await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  await admin.from("push_subs").delete().eq("user_id", id);
  // Anything they shared that's still waiting for review goes, with its files. Added posts stay.
  const { data: waiting } = await admin.from("posts").select("id, post_media ( key_full, key_thumb, key_tile )").eq("author_id", id).eq("status", "pending");
  if (waiting?.length) {
    await admin.from("posts").delete().in("id", waiting.map((w) => w.id));
    const keys = waiting.flatMap((w) => w.post_media.flatMap((m) => [m.key_full, m.key_thumb, m.key_tile ?? ""])).filter(Boolean);
    after(() => deleteObjects(keys));
  }
  revalidatePath("/people");
  return { ok: true };
}

/** Undoes removePerson: they can sign in again and see what their circle allows. */
export async function restorePerson(id: string): Promise<Result> {
  await parentActor();
  const admin = createAdmin();
  const { error } = await admin.from("profiles").update({ removed_at: null }).eq("id", id).not("removed_at", "is", null);
  if (error) return { ok: false, error: "They weren't brought back. Try again." };
  await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
  revalidatePath("/people");
  return { ok: true };
}

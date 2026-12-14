import "server-only";
import { createHash } from "node:crypto";
import { createAdmin } from "./supabase/admin";

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** An invite that can still be claimed, looked up with the server key (guests can't read invites). */
export async function findInvite(token: string) {
  const admin = createAdmin();
  const { data } = await admin
    .from("invites")
    .select("id, email, display_name, nickname, relationship, circle, side_of, created_by, expires_at, claimed_at, revoked_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!data || data.claimed_at || data.revoked_at || new Date(data.expires_at) < new Date()) return null;
  return data;
}

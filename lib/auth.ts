import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

/**
 * Who is signed in, checked locally: the session's JWT is verified against Supabase's public signing key
 * (cached), so there's no call to the Auth server on every request. Removed people are still shut out at
 * once because their profile carries removed_at.
 */
export const getUserId = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** The signed-in person and their profile, once per request. */
export const getMe = cache(async () => {
  const id = await getUserId();
  if (!id) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  const profile = data as Profile | null;
  return { id, profile: profile && !profile.removed_at ? profile : null };
});

export async function requireMe() {
  const me = await getMe();
  if (!me?.profile) redirect(me ? "/login?reason=no-access" : "/login");
  return me.profile;
}

export async function requireParent() {
  const me = await requireMe();
  if (me.role !== "parent") redirect("/");
  return me;
}

/** For Server Actions: throw instead of redirecting. */
export async function actor() {
  const me = await getMe();
  if (!me?.profile) throw new Error("Sign in again to continue.");
  return me.profile;
}

export async function parentActor() {
  const me = await actor();
  if (me.role !== "parent") throw new Error("Only parents can do that.");
  return me;
}

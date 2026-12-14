"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Result = { ok: true } | { ok: false; error: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendCode(email: string): Promise<Result> {
  email = email.trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, error: "Enter a full email address, like name@example.com." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  // Unknown emails get the same answer, so the page never reveals who is invited.
  if (error && error.status === 429) return { ok: false, error: "Too many codes requested. Wait a minute, then try again." };
  return { ok: true };
}

export async function verifyCode(email: string, code: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  if (error) return { ok: false, error: "That code didn't work. Check the latest email, or send a new code." };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

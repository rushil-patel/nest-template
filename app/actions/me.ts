"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdmin } from "@/lib/supabase/admin";
import { actor, parentActor } from "@/lib/auth";
import { deleteObjects, signPut } from "@/lib/media";
import { pushTo } from "@/lib/push";
import type { Result } from "./auth";
import { APP_NAME } from "@/lib/brand";

export async function updateMe(patch: { display_name?: string; nickname?: string }): Promise<Result> {
  const me = await actor();
  const name = patch.display_name?.trim().slice(0, 60);
  if (patch.display_name !== undefined && !name) return { ok: false, error: "Your name can't be empty." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      ...(name ? { display_name: name } : {}),
      ...(patch.nickname !== undefined && me.role === "parent" ? { nickname: patch.nickname.trim().slice(0, 40) || null } : {}),
    })
    .eq("id", me.id);
  if (error) return { ok: false, error: "Changes weren't saved." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function prepareAvatar(): Promise<{ key: string; url: string }> {
  const me = await actor();
  const key = `a/${me.id}/${randomBytes(9).toString("base64url")}.jpg`;
  return { key, url: await signPut(key) };
}

export async function setAvatar(key: string): Promise<Result> {
  const me = await actor();
  if (!key.startsWith(`a/${me.id}/`)) return { ok: false, error: "That photo didn't upload. Try again." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ avatar_key: key }).eq("id", me.id);
  if (error) return { ok: false, error: "Your photo wasn't saved." };
  // Only ever delete this person's own earlier upload, never whatever the column happens to hold.
  if (me.avatar_key?.startsWith(`a/${me.id}/`) && me.avatar_key !== key) await deleteObjects([me.avatar_key]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateSettings(patch: { baby_name?: string; birth_date?: string | null }): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  const name = patch.baby_name?.trim().slice(0, 40);
  const date = patch.birth_date && /^\d{4}-\d{2}-\d{2}$/.test(patch.birth_date) ? patch.birth_date : null;
  const { error } = await supabase
    .from("app_settings")
    .update({ ...(name ? { baby_name: name } : {}), ...(patch.birth_date !== undefined ? { birth_date: date } : {}), updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { ok: false, error: "Settings weren't saved." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function savePush(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<Result> {
  const me = await actor();
  if (!sub?.endpoint?.startsWith("https://")) return { ok: false, error: "Notifications aren't available on this device." };
  // A shared phone may still hold someone else's subscription for this browser.
  await createAdmin().from("push_subs").delete().eq("endpoint", sub.endpoint);
  const supabase = await createClient();
  const { error } = await supabase.from("push_subs").insert({ user_id: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
  if (error) return { ok: false, error: "Notifications couldn't be turned on." };
  return { ok: true };
}

export async function removePush(endpoint: string): Promise<Result> {
  await actor();
  const supabase = await createClient();
  await supabase.from("push_subs").delete().eq("endpoint", endpoint);
  return { ok: true };
}

/** Sends a notification to every device of the person asking, and says plainly what happened. */
export async function sendTestPush(): Promise<{ ok: boolean; message: string }> {
  const me = await actor();
  const r = await pushTo([me.id], { title: APP_NAME, body: "Notifications are working on this device.", url: "/me", tag: "nest-test" });
  if (!r.configured) return { ok: false, message: "Notifications aren't set up on the server yet." };
  if (!r.devices) return { ok: false, message: "No device is signed up yet. Turn notifications on first." };
  if (r.sent === r.devices) return { ok: true, message: r.devices === 1 ? "Sent. It should arrive in a few seconds." : `Sent to your ${r.devices} devices.` };
  const gone = r.failed.some((c) => c === 404 || c === 410);
  return {
    ok: r.sent > 0,
    message: gone ? "This device's sign-up had expired. Turn notifications off and on again, then retry." : `The push service didn't accept it (code ${r.failed.join(", ")}). Try turning notifications off and on.`,
  };
}

/** The Sunday "This week with…" email, on or off for yourself. */
export async function setWeeklyEmail(on: boolean): Promise<Result> {
  const me = await actor();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ weekly_email: on }).eq("id", me.id);
  if (error) return { ok: false, error: "That wasn't saved. Try again." };
  return { ok: true };
}

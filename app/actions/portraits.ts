"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parentActor } from "@/lib/auth";
import type { Result } from "./auth";
import { APP_NAME } from "@/lib/brand";

/** A parent picks the photo for one month of the flipbook (replacing any earlier pick). */
export async function setPortrait(month: number, mediaId: string): Promise<Result> {
  const me = await parentActor();
  if (!Number.isInteger(month) || month < 0 || month > 240) return { ok: false, error: "That month isn't in the flipbook." };
  const supabase = await createClient();
  const { error } = await supabase.from("portraits").upsert({ month, media_id: mediaId, set_by: me.id }, { onConflict: "month" });
  if (error) return { ok: false, error: /Pick a photo/.test(error.message) ? `Pick a photo from a moment in ${APP_NAME}.` : "The portrait wasn't saved." };
  revalidatePath("/flipbook");
  return { ok: true };
}

export async function clearPortrait(month: number): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  const { error } = await supabase.from("portraits").delete().eq("month", month);
  if (error) return { ok: false, error: "The portrait wasn't removed." };
  revalidatePath("/flipbook");
  return { ok: true };
}

"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { actor } from "@/lib/auth";
import { deleteObjects, MAX_VOICE_BYTES, objectSize, signPut } from "@/lib/media";
import { MAX_VOICE, todayIn, VOICE_TYPES } from "@/lib/letters";
import { tz } from "@/lib/letterStore";
import { notifyLetter } from "@/lib/notify";
import type { Result } from "./auth";
import { APP_NAME } from "@/lib/brand";

/** A place to upload a voice note before the letter is sealed. */
export async function prepareVoice(type: string): Promise<{ ok: true; key: string; url: string } | { ok: false; error: string }> {
  const me = await actor();
  const base = type.split(";")[0].trim();
  const ext = VOICE_TYPES[base];
  if (!ext) return { ok: false, error: `This phone records in a format ${APP_NAME} can't keep. Write the letter instead.` };
  const key = `m/letters/${me.id}/${randomBytes(12).toString("base64url")}.${ext}`;
  return { ok: true, key, url: await signPut(key) };
}

export type LetterInput = {
  id?: string;
  body: string;
  occasion: string;
  openOn: string | null;
  voice: { key: string; type: string; seconds: number } | null;
};

export async function saveLetter(input: LetterInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const me = await actor();
  const body = input.body.replace(/\r\n/g, "\n").trim().slice(0, 20000);
  const occasion = input.occasion.trim().slice(0, 60);
  if (!occasion) return { ok: false, error: "Pick when the letter opens." };
  if (input.openOn !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(input.openOn) || input.openOn <= todayIn(tz()))) return { ok: false, error: "Pick a day still to come." };
  // Changing a letter without touching its voice note sends the marker "keep".
  const keep = !!input.id && input.voice?.key === "keep";
  const voice = keep ? null : input.voice;
  if (!body && !voice && !keep) return { ok: false, error: "Write something or record a voice note first." };
  if (voice) {
    if (!voice.key.startsWith(`m/letters/${me.id}/`) || !VOICE_TYPES[voice.type.split(";")[0]]) return { ok: false, error: "The voice note didn't upload. Record it again." };
    const size = await objectSize(voice.key);
    if (!size) return { ok: false, error: "The voice note didn't upload. Record it again." };
    if (size > MAX_VOICE_BYTES) {
      await deleteObjects([voice.key]);
      return { ok: false, error: "That voice note is too long. Keep it under ten minutes." };
    }
  }
  const row = {
    body: body || null,
    occasion,
    open_on: input.openOn,
    ...(keep
      ? {}
      : {
          audio_key: voice?.key ?? null,
          audio_type: voice ? voice.type.split(";")[0] : null,
          audio_seconds: voice ? Math.min(MAX_VOICE, Math.max(1, Math.round(voice.seconds))) : null,
        }),
  };
  const supabase = await createClient();
  if (input.id) {
    const { data: before } = await supabase.from("letters").select("audio_key").eq("id", input.id).eq("author_id", me.id).maybeSingle();
    if (!before) return { ok: false, error: "Only the writer can change a letter." };
    const { error } = await supabase.from("letters").update(row).eq("id", input.id);
    if (error) return { ok: false, error: /opened/.test(error.message) ? "This letter has been opened, so it can't change now." : "The letter wasn't saved. Try again." };
    if (!keep && before.audio_key && before.audio_key !== voice?.key && before.audio_key.startsWith(`m/letters/${me.id}/`)) await deleteObjects([before.audio_key]);
    revalidatePath("/letters", "layout");
    return { ok: true, id: input.id };
  }
  const { data, error } = await supabase.from("letters").insert(row).select("id").single();
  if (error || !data) return { ok: false, error: error && /tomorrow/.test(error.message) ? "That's a lot of letters for one day. Try again tomorrow." : "The letter wasn't saved. Try again." };
  after(() => notifyLetter(occasion, me));
  revalidatePath("/letters", "layout");
  return { ok: true, id: data.id };
}

/** A voice note recorded but not kept (re-recorded, or the letter abandoned). */
export async function discardVoice(key: string): Promise<Result> {
  const me = await actor();
  if (!key.startsWith(`m/letters/${me.id}/`)) return { ok: false, error: "Not yours." };
  const supabase = await createClient();
  const { data } = await supabase.from("letters").select("id").eq("audio_key", key).maybeSingle();
  if (!data) await deleteObjects([key]);
  return { ok: true };
}

/** The writer (or a parent) takes a letter back. */
export async function deleteLetter(id: string): Promise<Result> {
  await actor();
  const supabase = await createClient();
  const { data } = await supabase.from("letters").delete().eq("id", id).select("audio_key, author_id");
  if (!data?.length) return { ok: false, error: "The letter wasn't removed." };
  const key = data[0].audio_key;
  if (key?.startsWith(`m/letters/${data[0].author_id}/`)) await deleteObjects([key]);
  revalidatePath("/letters", "layout");
  return { ok: true };
}

/** Parents open a letter that was waiting for them (no date). */
export async function unsealLetter(id: string): Promise<Result> {
  const me = await actor();
  if (me.role !== "parent") return { ok: false, error: "Only parents unseal letters." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("letters").update({ opened_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "That letter opens on its own day." };
  revalidatePath("/letters", "layout");
  return { ok: true };
}

import "server-only";
import { createClient } from "./supabase/server";
import { signGet } from "./media";
import { callName } from "./people";
import { isOpen, todayIn, type Envelope, type Letter } from "./letters";
import { timeZone } from "./brand";

export const tz = timeZone;

type EnvelopeRow = { id: string; author_id: string; occasion: string; open_on: string | null; opened_at: string | null; created_at: string };

/** Every envelope in Nest (never what's inside), with whether the signed-in person may read each one. */
export async function loadEnvelopes(me: string): Promise<{ envelopes: Envelope[]; today: string }> {
  const supabase = await createClient();
  const today = todayIn(tz());
  const [{ data: rows }, { data: readable }, { data: people }] = await Promise.all([
    supabase.rpc("letter_envelopes"),
    supabase.from("letters").select("id"),
    supabase.from("profiles").select("id, display_name, nickname"),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, callName(p)]));
  const canRead = new Set((readable ?? []).map((r) => r.id));
  const envelopes = ((rows ?? []) as EnvelopeRow[]).map((r) => ({
    id: r.id,
    authorId: r.author_id,
    from: r.author_id === me ? "You" : (names.get(r.author_id) ?? "Someone"),
    occasion: r.occasion,
    openOn: r.open_on,
    openedAt: r.opened_at,
    createdAt: r.created_at,
    open: isOpen({ openOn: r.open_on, openedAt: r.opened_at }, today),
    readable: canRead.has(r.id),
    mine: r.author_id === me,
  }));
  return { envelopes, today };
}

/** One letter, if the signed-in person may read it (RLS decides). */
export async function loadLetter(id: string, me: string): Promise<{ letter: Letter | null; envelope: Envelope | null; today: string }> {
  const { envelopes, today } = await loadEnvelopes(me);
  const envelope = envelopes.find((e) => e.id === id) ?? null;
  if (!envelope?.readable) return { letter: null, envelope, today };
  const supabase = await createClient();
  const { data } = await supabase.from("letters").select("body, audio_key, audio_type, audio_seconds").eq("id", id).maybeSingle();
  if (!data) return { letter: null, envelope, today };
  return {
    envelope,
    today,
    letter: { ...envelope, body: data.body, audio: data.audio_key ? await signGet(data.audio_key) : null, audioType: data.audio_type, audioSeconds: data.audio_seconds },
  };
}

/** "Dev and Maya" for everyone else; "you two" for a parent. */
export async function parentsLine(meIsParent: boolean) {
  if (meIsParent) return "You two";
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("display_name, nickname").eq("role", "parent").is("removed_at", null).order("created_at");
  const names = (data ?? []).map(callName);
  return names.length ? names.join(" and ") : "The parents";
}

/** Who can read a letter early, said plainly to the person writing it. */
export async function privacyLine(isParent: boolean) {
  if (isParent) return "Until it opens, only you two can read it.";
  return `Until it opens, only you, ${await parentsLine(false)} can read it.`;
}

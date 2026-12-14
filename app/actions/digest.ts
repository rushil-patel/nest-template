"use server";

import { revalidatePath } from "next/cache";
import { createAdmin } from "@/lib/supabase/admin";
import { parentActor } from "@/lib/auth";
import { currentDraft, lapsed, planDraft, previewLetter, sendDraft } from "@/lib/digest";
import type { Result } from "./auth";
import { APP_NAME } from "@/lib/brand";

/** A parent's look at one person's letter, exactly as it will arrive (pictures from storage). */
export async function previewFor(personId: string): Promise<string | null> {
  await parentActor();
  const draft = await currentDraft();
  if (!draft) return null;
  return previewLetter(await planDraft(draft), personId);
}

/**
 * Sends this week's email: only ever from a parent's tap. The draft is claimed first, so two taps (or both
 * parents at once) can't send it twice.
 */
export async function sendThisWeek(weekOf: string): Promise<Result & { sent?: number; failed?: number }> {
  const me = await parentActor();
  const draft = await currentDraft();
  if (!draft || draft.week_of !== weekOf) return { ok: false, error: "This week's email isn't ready yet." };
  if (lapsed(draft)) return { ok: false, error: "This week's email is too old to send now. Next Sunday's will be ready as usual." };
  const admin = createAdmin();
  const { data: claimed } = await admin
    .from("digest_drafts")
    .update({ sent_at: new Date().toISOString(), sent_by: me.id })
    .eq("week_of", weekOf)
    .is("sent_at", null)
    .is("skipped_at", null)
    .select("week_of")
    .maybeSingle();
  if (!claimed) return { ok: false, error: "This week's email was already sent or skipped." };
  const { sent, failed } = await sendDraft(draft);
  if (!sent && failed) {
    // Nothing got through (usually the mail login): reopen the draft so it can be sent once that's fixed.
    await admin.from("digest_drafts").update({ sent_at: null, sent_by: null }).eq("week_of", weekOf);
    return { ok: false, error: `The email couldn't be sent, so nobody got it. ${APP_NAME}'s mail sign-in needs fixing; then try again.` };
  }
  await admin.from("digest_drafts").update({ sent_count: sent, failed_count: failed }).eq("week_of", weekOf);
  revalidatePath("/email");
  return { ok: true, sent, failed };
}

/** Don't send this week's at all. */
export async function skipThisWeek(weekOf: string): Promise<Result> {
  const me = await parentActor();
  const { data } = await createAdmin()
    .from("digest_drafts")
    .update({ skipped_at: new Date().toISOString(), skipped_by: me.id })
    .eq("week_of", weekOf)
    .is("sent_at", null)
    .is("skipped_at", null)
    .select("week_of")
    .maybeSingle();
  if (!data) return { ok: false, error: "This week's email was already sent or skipped." };
  revalidatePath("/email");
  return { ok: true };
}

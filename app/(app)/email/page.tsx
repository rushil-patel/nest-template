import type { Metadata } from "next";
import { requireParent } from "@/lib/auth";
import { currentDraft, DRAFT_DAYS, lapsed, planDraft } from "@/lib/digest";
import { callName } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";
import { EmailView, type DraftState } from "./EmailView";

export const metadata: Metadata = { title: "This week's email" };

/** Parents only: review the week's email and send it (or skip it). Nothing goes out without this. */
export default async function EmailPage() {
  await requireParent();
  const draft = await currentDraft();
  let state: DraftState = { kind: "none" };
  if (draft) {
    const supabase = await createClient();
    const ids = [draft.sent_by, draft.skipped_by].filter((x): x is string => !!x);
    const { data: who } = ids.length ? await supabase.from("profiles").select("id, display_name, nickname").in("id", ids) : { data: [] };
    const name = (id: string | null) => {
      const p = who?.find((w) => w.id === id);
      return p ? callName(p) : "one of you";
    };
    if (draft.sent_at) state = { kind: "sent", at: draft.sent_at, by: name(draft.sent_by), count: draft.sent_count, failed: draft.failed_count };
    else if (draft.skipped_at) state = { kind: "skipped", at: draft.skipped_at, by: name(draft.skipped_by) };
    else if (lapsed(draft)) state = { kind: "lapsed", days: DRAFT_DAYS };
    else {
      const plan = await planDraft(draft);
      state = {
        kind: "ready",
        weekOf: draft.week_of,
        letters: plan.letters.map((l) => ({ id: l.id, name: l.name, moments: l.picks.map((p) => p.milestone || p.caption || "A new moment") })),
      };
    }
  }
  return <EmailView state={state} />;
}

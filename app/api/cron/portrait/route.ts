import { createHash, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/admin";
import { pushTo } from "@/lib/push";
import { todayIn } from "@/lib/letters";
import { monthLabel, monthsOld, monthDay } from "@/lib/portraits";
import { timeZone } from "@/lib/brand";

/**
 * Daily Vercel Cron, mid-morning for the family: on each monthly birthday, remind the parents to take this
 * month's portrait (unless they already picked one). Also tells them when a letter's day has come.
 */
export async function GET(req: Request) {
  if (!authorized(req.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });
  const admin = createAdmin();
  const today = todayIn(timeZone());
  const { data: settings } = await admin.from("app_settings").select("baby_name, birth_date").eq("id", 1).maybeSingle();
  const { data: parents } = await admin.from("profiles").select("id").eq("role", "parent").is("removed_at", null);
  const to = (parents ?? []).map((p) => p.id);
  const name = settings?.baby_name ?? "Baby";
  const sent: string[] = [];

  const birth = settings?.birth_date;
  const month = birth ? monthsOld(birth, today) : -1;
  if (birth && month >= 1 && monthDay(birth, month) === today && to.length) {
    const { data: done } = await admin.from("portraits").select("month").eq("month", month).maybeSingle();
    if (!done) {
      await pushTo(to, { title: name, body: `${name} is ${monthLabel(month).toLowerCase()} old today. Time for this month's portrait: same spot, same light.`, url: "/flipbook", tag: `portrait-${month}` });
      sent.push(`portrait ${month}`);
    }
  }

  // Letters whose day is today.
  const { data: letters } = await admin.from("letters").select("id, occasion").eq("open_on", today);
  if (letters?.length && to.length) {
    const body = letters.length === 1 ? `A letter for ${name} opens today: ${letters[0].occasion}` : `${letters.length} letters for ${name} open today`;
    await pushTo(to, { title: name, body, url: letters.length === 1 ? `/letters/${letters[0].id}` : "/letters", tag: `letters-${today}` });
    sent.push(`letters ${letters.length}`);
  }
  return Response.json({ ok: true, today, sent });
}

function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(header), h(`Bearer ${secret}`));
}

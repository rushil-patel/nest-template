import { createHash, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/admin";
import { prepareDraft } from "@/lib/digest";
import { pushTo } from "@/lib/push";

/**
 * Sunday-morning Vercel Cron: prepares the week's "This week with…" email and tells the parents. It never
 * sends anything itself: a parent reviews and sends it from the app (/email).
 */
export async function GET(req: Request) {
  if (!authorized(req.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });
  const { draft, created, plan } = await prepareDraft();
  const people = plan.letters.length;
  let told = false;
  if (created && people) {
    const { data: parents } = await createAdmin().from("profiles").select("id").eq("role", "parent").is("removed_at", null);
    const body = `${people === 1 ? "1 person has" : `${people} people have`} moments they haven't seen. Have a look and send it.`;
    await pushTo((parents ?? []).map((p) => p.id), { title: "This week's email is ready", body, url: "/email", tag: `digest-${draft.week_of}` });
    told = true;
  }
  return Response.json({ ok: true, weekOf: draft.week_of, people, told });
}

function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(header), h(`Bearer ${secret}`));
}

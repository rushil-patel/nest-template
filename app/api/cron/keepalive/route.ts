import { createHash, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/admin";
import { makeTiles } from "@/lib/tiles";

/** Daily Vercel Cron: a tiny query so Supabase's free tier never pauses the project, plus gallery tile catch-up. */
export async function GET(req: Request) {
  if (!authorized(req.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });
  const { error } = await createAdmin().from("app_settings").select("id").limit(1);
  // Also catches up on gallery tiles (older photos, or any that failed right after posting).
  const tiles = await makeTiles();
  return Response.json({ ok: !error, tiles });
}

/** Constant-time check of the cron secret (hashing first makes the lengths equal). */
function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(header), h(`Bearer ${secret}`));
}

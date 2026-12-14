import { createHash, timingSafeEqual } from "node:crypto";
import { checkBackup, runBackup } from "@/lib/backup";

export const maxDuration = 300;

/** Nightly Vercel Cron: copies new photos and a database snapshot into the backup bucket. */
export async function GET(req: Request) {
  if (!authorized(req.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });
  // ?check=1 copies one photo to a scratch key and back, to prove the copy path works (nothing is kept).
  if (new URL(req.url).searchParams.has("check")) return Response.json(await checkBackup());
  return Response.json(await runBackup());
}

function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(header), h(`Bearer ${secret}`));
}

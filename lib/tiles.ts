import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { createAdmin } from "./supabase/admin";
import { getObject, putObject } from "./media";

/** Gallery tiles are square crops about 130pt wide at up to 3x: a short side of 384px is sharp enough. */
const SHORT_SIDE = 384;

/**
 * Makes the small gallery image for photos and clips that don't have one yet, from their 900px thumbnail
 * (a clip's poster frame). Runs after a post is published, and in the daily cron to catch up on anything missed.
 * Returns how many it made and how many are still waiting.
 */
export async function makeTiles({ postId, limit = 40 }: { postId?: string; limit?: number } = {}) {
  const db = createAdmin();
  let q = db.from("post_media").select("id, key_thumb").is("key_tile", null).limit(limit);
  if (postId) q = q.eq("post_id", postId);
  const { data } = await q;
  let made = 0;
  for (const m of data ?? []) {
    try {
      const src = await getObject(m.key_thumb);
      const out = await sharp(src)
        .rotate()
        .resize({ width: SHORT_SIDE, height: SHORT_SIDE, fit: "outside", withoutEnlargement: true })
        .webp({ quality: 74 })
        .toBuffer();
      const dir = m.key_thumb.slice(0, m.key_thumb.lastIndexOf("/") + 1);
      const key = `${dir}${randomBytes(12).toString("base64url")}.webp`;
      await putObject(key, out, "image/webp");
      const { error } = await db.from("post_media").update({ key_tile: key }).eq("id", m.id).is("key_tile", null);
      if (!error) made++;
    } catch (e) {
      console.error("tile failed", m.id, (e as Error).message);
    }
  }
  const { count } = await db.from("post_media").select("id", { count: "exact", head: true }).is("key_tile", null);
  return { made, remaining: count ?? 0 };
}

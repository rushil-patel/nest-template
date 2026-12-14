import "server-only";
import { gzipSync } from "node:zlib";
import { AwsClient } from "aws4fetch";
import { createAdmin } from "@/lib/supabase/admin";
import { getObjectWithType, objectUrl } from "@/lib/media";

/*
  Nightly backup into a second bucket (BACKUP_BUCKET), with its own key that can only touch that bucket.
  - Photos, clips and profile pictures are copied once each (keys never change, so a copy is final).
  - The database is saved as a dated, gzipped JSON snapshot: everything needed to rebuild the posts.
  - The bucket has a 30-day lock on m/, a/ and db/, so nothing in it can be deleted or overwritten for
    30 days, whatever happens to the app or its keys. After that, photos deleted in Nest are removed
    here too, and old daily snapshots thin out to one a month.
*/

const KEEP_DELETED_DAYS = 30;
const KEEP_DAILY_DAYS = 60;
const DAY = 86_400_000;

let client: AwsClient | null = null;
function store() {
  client ??= new AwsClient({
    accessKeyId: process.env.BACKUP_R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.BACKUP_R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: process.env.R2_REGION || "auto",
  });
  return client;
}

const bucket = () => process.env.BACKUP_BUCKET!;
export const backupConfigured = () => !!(process.env.BACKUP_BUCKET && process.env.BACKUP_R2_ACCESS_KEY_ID && process.env.BACKUP_R2_SECRET_ACCESS_KEY);

async function put(key: string, body: Uint8Array | string, type: string) {
  // State the size: on Vercel the request otherwise goes out without a length, and R2 refuses it (411).
  const bytes = typeof body === "string" ? Buffer.from(body) : Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  const res = await store().fetch(objectUrl(key, bucket()).toString(), {
    method: "PUT",
    body: bytes as unknown as BodyInit,
    headers: { "content-type": type, "content-length": String(bytes.byteLength) },
  });
  if (!res.ok) throw new Error(`backup put ${res.status}`);
}

async function del(key: string) {
  const res = await store().fetch(objectUrl(key, bucket()).toString(), { method: "DELETE" });
  return res.ok || res.status === 404;
}

async function read(key: string) {
  const res = await store().fetch(objectUrl(key, bucket()).toString());
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`backup get ${res.status}`);
  return res.text();
}

/** Every key in the backup bucket (S3 ListObjectsV2, a thousand at a time). */
async function listAll() {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const url = objectUrl("", bucket());
    url.pathname = url.pathname.replace(/\/$/, "");
    url.searchParams.set("list-type", "2");
    if (token) url.searchParams.set("continuation-token", token);
    const res = await store().fetch(url.toString());
    if (!res.ok) throw new Error(`backup list ${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(unxml(m[1]));
    token = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1];
    if (token) token = unxml(token);
  } while (token);
  return keys;
}

const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/**
 * Proves the copy path works end to end: copies the newest full-size photo to a scratch key outside the
 * locked prefixes, reads its size back, and deletes it.
 */
export async function checkBackup() {
  if (!backupConfigured()) return { ok: false, error: "not configured" };
  const { data } = await createAdmin().from("post_media").select("key_full").order("id", { ascending: false }).limit(1);
  const key = data?.[0]?.key_full;
  if (!key) return { ok: true, note: "no photos yet" };
  const scratch = `tmp/check-${Date.now()}`;
  try {
    const { body, type } = await getObjectWithType(key);
    await put(scratch, body, type);
    const back = await store().fetch(objectUrl(scratch, bucket()).toString(), { method: "HEAD" });
    await del(scratch);
    return { ok: back.ok && Number(back.headers.get("content-length")) === body.length, bytes: body.length };
  } catch (e) {
    await del(scratch).catch(() => {});
    return { ok: false, error: e instanceof Error ? `${e.name}: ${e.message}${e.cause ? ` (${String(e.cause)})` : ""}` : String(e) };
  }
}

/** The app's own tables, as they are now. Push subscriptions and invite links are left out on purpose. */
async function snapshot() {
  const admin = createAdmin();
  const tables = ["app_settings", "profiles", "posts", "post_media", "comments", "stickers", "reactions", "letters", "portraits"] as const;
  const out: Record<string, unknown> = { taken_at: new Date().toISOString(), version: 1 };
  for (const t of tables) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from(t).select("*").range(from, from + 999);
      if (error) throw new Error(`snapshot ${t}: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  // Who each profile belongs to (sign-in emails), so accounts could be recreated.
  const users: { id: string; email?: string; created_at: string }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`snapshot users: ${error.message}`);
    users.push(...data.users.map((u) => ({ id: u.id, email: u.email, created_at: u.created_at })));
    if (data.users.length < 1000) break;
  }
  out.users = users;
  return out;
}

/** The storage keys Nest uses now: full photos and clips, thumbnails, profile pictures, voice notes. */
async function liveKeys() {
  const admin = createAdmin();
  const keys = new Set<string>();
  const full = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("post_media").select("key_full, key_thumb").range(from, from + 999);
    (data ?? []).forEach((m) => (keys.add(m.key_full), keys.add(m.key_thumb), full.add(m.key_full)));
    if (!data || data.length < 1000) break;
  }
  const { data: people } = await admin.from("profiles").select("avatar_key").not("avatar_key", "is", null);
  (people ?? []).forEach((p) => p.avatar_key && keys.add(p.avatar_key));
  // Voice notes on letters (stored under m/letters/, so the backup's lock covers them).
  const { data: letters } = await admin.from("letters").select("audio_key").not("audio_key", "is", null);
  (letters ?? []).forEach((l) => l.audio_key && keys.add(l.audio_key));
  return { keys, full };
}

type State = { missingSince: Record<string, string> };

/**
 * One nightly run. Stops copying when `budgetMs` is nearly used (a long video backlog finishes the next
 * night) and reports how many are left.
 */
export async function runBackup({ budgetMs = 240_000 }: { budgetMs?: number } = {}) {
  const started = Date.now();
  const admin = createAdmin();
  const status = async (s: { ok: boolean; photos?: number; copied?: number; remaining?: number; note?: string | null }) =>
    admin.from("backup_status").update({ ran_at: new Date().toISOString(), ok: s.ok, photos: s.photos ?? 0, copied: s.copied ?? 0, remaining: s.remaining ?? 0, note: s.note ?? null }).eq("id", 1);

  if (!backupConfigured()) {
    await status({ ok: false, note: "Backup isn't set up yet." });
    return { ok: false, note: "not configured" };
  }

  try {
    const [stored, { keys: live, full }] = await Promise.all([listAll(), liveKeys()]);
    const have = new Set(stored);

    // 1. Copy anything new. Keys never change, so a copy only happens once.
    const missing = [...live].filter((k) => !have.has(k));
    let copied = 0;
    const failed: string[] = [];
    let firstError: string | null = null;
    for (const key of missing) {
      if (Date.now() - started > budgetMs) break;
      try {
        const { body, type } = await getObjectWithType(key);
        await put(key, body, type);
        have.add(key);
        copied++;
      } catch (e) {
        failed.push(key);
        firstError ??= e instanceof Error ? `${e.name}: ${e.message}${e.cause ? ` (${String(e.cause)})` : ""}` : String(e);
      }
    }

    // 2. Today's database snapshot.
    const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, "");
    await put(`db/${stamp}.json.gz`, gzipSync(JSON.stringify(await snapshot())), "application/gzip");

    // 3. Things deleted in Nest leave the backup after 30 days (the bucket lock enforces at least that).
    const prevRaw = await read("state.json");
    const prev: State = prevRaw ? JSON.parse(prevRaw) : { missingSince: {} };
    const now = new Date();
    const state: State = { missingSince: {} };
    for (const key of stored) {
      if (!/^(m|a)\//.test(key) || live.has(key)) continue;
      const since = prev.missingSince[key] ?? now.toISOString();
      if (now.getTime() - Date.parse(since) > KEEP_DELETED_DAYS * DAY) {
        if (!(await del(key))) state.missingSince[key] = since;
      } else state.missingSince[key] = since;
    }
    // Daily snapshots for 60 days, then the first of each month for good.
    for (const key of stored) {
      const m = key.match(/^db\/(\d{4}-\d{2}-(\d{2}))T\d{4,6}\.json\.gz$/);
      if (m && m[2] !== "01" && now.getTime() - Date.parse(m[1]) > KEEP_DAILY_DAYS * DAY) await del(key);
    }
    await put("state.json", JSON.stringify(state), "application/json");

    const remaining = missing.length - copied;
    // Photos and clips safely in the backup (thumbnails and profile pictures are copied too, but not counted).
    const photos = [...full].filter((k) => have.has(k)).length;
    const note = failed.length ? `${failed.length} couldn't be copied; they'll be tried again tomorrow.` : remaining ? `${remaining} still to copy; they'll go tomorrow.` : null;
    await status({ ok: failed.length === 0, photos, copied, remaining, note });
    return { ok: failed.length === 0, photos, copied, remaining, failed: failed.length, error: firstError };
  } catch (e) {
    await status({ ok: false, note: "The backup didn't finish. It will try again tomorrow." });
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

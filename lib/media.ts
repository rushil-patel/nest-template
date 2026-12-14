import "server-only";
import { AwsClient } from "aws4fetch";

let client: AwsClient | null = null;
function r2() {
  client ??= new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: process.env.R2_REGION || "auto",
  });
  return client;
}

/** Where photos are served from, so pages can open the connection early. */
export function mediaOrigin() {
  return new URL(process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).origin;
}

export function objectUrl(key: string, bucket = process.env.R2_BUCKET!) {
  const safe = key.split("/").map(encodeURIComponent).join("/");
  // R2_ENDPOINT lets local dev point at any S3-compatible store (Supabase local storage).
  const endpoint = process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return new URL(`${endpoint}/${bucket}/${safe}`);
}

/** AWS date stamp floored to the hour, so a key signs to the same URL all hour and the browser can cache it. */
function hourStamp() {
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString().replace(/[-:]|\.\d{3}/g, "");
}

/** Read URL, valid for one to two hours. */
export async function signGet(key: string) {
  const url = objectUrl(key);
  url.searchParams.set("X-Amz-Expires", "7200");
  const req = await r2().sign(url.toString(), { method: "GET", aws: { signQuery: true, datetime: hourStamp() } });
  return req.url;
}

export async function signMany<K extends string>(keys: K[]) {
  const unique = [...new Set(keys.filter(Boolean))];
  const urls = await Promise.all(unique.map(signGet));
  return new Map(unique.map((k, i) => [k, urls[i]]));
}

/** Upload URL, valid for 15 minutes. */
export async function signPut(key: string) {
  const url = objectUrl(key);
  url.searchParams.set("X-Amz-Expires", "900");
  const req = await r2().sign(url.toString(), { method: "PUT", aws: { signQuery: true } });
  return req.url;
}

/** Server-side read of one object (for making gallery tiles). */
export async function getObject(key: string) {
  const res = await r2().fetch(objectUrl(key).toString(), { method: "GET" });
  if (!res.ok) throw new Error(`get ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Server-side read with its content type (for copying into the backup). */
export async function getObjectWithType(key: string) {
  const res = await r2().fetch(objectUrl(key).toString(), { method: "GET" });
  if (!res.ok) throw new Error(`get ${res.status}`);
  return { body: new Uint8Array(await res.arrayBuffer()), type: res.headers.get("content-type") || "application/octet-stream" };
}

/** Server-side write of one object. Keys are never reused, so it can be cached for good. */
export async function putObject(key: string, body: Uint8Array, type: string) {
  const res = await r2().fetch(objectUrl(key).toString(), {
    method: "PUT",
    body: body as unknown as BodyInit,
    headers: { "content-type": type, "cache-control": "private, max-age=31536000, immutable" },
  });
  if (!res.ok) throw new Error(`put ${res.status}`);
}

/** Size of an uploaded object, or null if it isn't there. */
export async function objectSize(key: string) {
  const res = await r2().fetch(objectUrl(key).toString(), { method: "HEAD" });
  return res.ok ? Number(res.headers.get("content-length")) : null;
}

export async function deleteObjects(keys: string[]) {
  await Promise.allSettled(keys.map((k) => r2().fetch(objectUrl(k).toString(), { method: "DELETE" })));
}

export const MEDIA_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
/** Ten minutes of speech is well under this in any format a phone records. */
export const MAX_VOICE_BYTES = 30 * 1024 * 1024;

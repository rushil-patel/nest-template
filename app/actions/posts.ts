"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdmin } from "@/lib/supabase/admin";
import { actor, parentActor } from "@/lib/auth";
import { deleteObjects, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, MEDIA_TYPES, signPut } from "@/lib/media";
import { loadFeed } from "@/lib/feed";
import { notifyApproved, notifyDeclined, notifyNewPost, notifyReview } from "@/lib/notify";
import { makeTiles } from "@/lib/tiles";
import type { Profile } from "@/lib/types";
import type { Result } from "./auth";

/** Parents always; guests when a parent has switched sharing on for them. */
async function sharer(): Promise<Profile> {
  const me = await actor();
  if (me.role !== "parent" && !me.can_share) throw new Error("Ask a parent to let you add photos.");
  return me;
}

/** Storage keys made by prepareUpload: the post's own folder, a random name, a known extension. */
const keyFor = (postId: string, exts: string) => new RegExp(`^m/${postId}/[A-Za-z0-9_-]+\\.(${exts})$`);

export type UploadRequest = { type: string; size: number }[];
export type UploadSlot = { key: string; url: string };

/** Signed upload URLs for one post. Files go from the phone straight to storage. */
export async function prepareUpload(files: UploadRequest): Promise<{ ok: true; postId: string; slots: UploadSlot[] } | { ok: false; error: string }> {
  await sharer();
  if (!files.length || files.length > 40) return { ok: false, error: "Add between 1 and 20 photos or videos." };
  for (const f of files) {
    const ext = MEDIA_TYPES[f.type];
    if (!ext) return { ok: false, error: "That file type isn't supported. Use photos, or MP4/MOV videos." };
    const limit = f.type.startsWith("video/") ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES;
    if (f.size > limit) return { ok: false, error: "A video is over 100 MB. Trim it to under a minute and try again." };
  }
  const postId = randomUUID();
  const slots = await Promise.all(
    files.map(async (f) => {
      const key = `m/${postId}/${randomBytes(12).toString("base64url")}.${MEDIA_TYPES[f.type]}`;
      return { key, url: await signPut(key) };
    }),
  );
  return { ok: true, postId, slots };
}

export type NewMedia = {
  kind: "photo" | "video";
  key_full: string;
  key_thumb: string;
  width: number;
  height: number;
  duration_s?: number | null;
  thumbhash?: string | null;
};

export async function publishPost(input: {
  postId: string;
  caption?: string;
  milestone?: string;
  taken_at?: string;
  audience: number;
  media: NewMedia[];
}): Promise<{ ok: true; id: string; pending: boolean } | { ok: false; error: string }> {
  const me = await sharer();
  const guest = me.role !== "parent";
  if (!/^[0-9a-f-]{36}$/i.test(input.postId)) return { ok: false, error: "Upload didn't match this post. Start again." };
  if (!input.media.length || input.media.length > 20) return { ok: false, error: "Add between 1 and 20 photos or videos." };
  const full = keyFor(input.postId, "webp|jpg|mp4|mov"), thumb = keyFor(input.postId, "webp|jpg");
  if (!input.media.every((m) => full.test(m.key_full) && thumb.test(m.key_thumb)))
    return { ok: false, error: "Upload didn't match this post. Start again." };
  // Guests' posts go to everyone, without a milestone, once a parent adds them (the database enforces this too).
  const audience = guest ? 1 : [1, 2, 3].includes(input.audience) ? input.audience : 1;
  const taken = input.taken_at && !Number.isNaN(Date.parse(input.taken_at)) ? input.taken_at : new Date().toISOString();

  const supabase = await createClient();
  const caption = input.caption?.trim().slice(0, 2000) || null;
  const { error } = await supabase.from("posts").insert({
    id: input.postId,
    author_id: me.id,
    caption,
    milestone: guest ? null : input.milestone?.trim().slice(0, 60) || null,
    taken_at: taken,
    audience,
    status: guest ? "pending" : "published",
  });
  if (error) return { ok: false, error: /limit/i.test(error.message) ? "That's a lot of photos for one day. Try again tomorrow." : "The post wasn't saved. Try again." };
  const { error: mErr } = await supabase.from("post_media").insert(
    input.media.map((m, i) => ({
      post_id: input.postId,
      kind: m.kind === "video" ? "video" : "photo",
      key_full: m.key_full,
      key_thumb: m.key_thumb,
      width: Math.max(1, Math.round(m.width)),
      height: Math.max(1, Math.round(m.height)),
      duration_s: m.duration_s ?? null,
      thumbhash: m.thumbhash?.slice(0, 200) ?? null,
      position: i,
    })),
  );
  if (mErr) {
    await supabase.from("posts").delete().eq("id", input.postId);
    after(() => deleteObjects(input.media.flatMap((m) => [m.key_full, m.key_thumb])));
    return { ok: false, error: /limit/i.test(mErr.message) ? "That's a lot of photos for one day. Try again tomorrow." : "The photos weren't saved. Try again." };
  }

  const videos = input.media.filter((m) => m.kind === "video").length;
  if (guest) after(() => notifyReview({ id: input.postId, count: input.media.length, videos }, me));
  else after(() => notifyNewPost({ id: input.postId, audience, caption, count: input.media.length, videos }, me));
  // The gallery's small images, made from the thumbnails once they're in storage.
  after(() => makeTiles({ postId: input.postId }).then(() => revalidatePath("/gallery")));
  revalidatePath("/");
  return { ok: true, id: input.postId, pending: guest };
}

export async function updatePost(id: string, patch: { caption?: string; milestone?: string; audience?: number; taken_at?: string }): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  const { error } = await supabase
    .from("posts")
    .update({
      ...(patch.caption !== undefined ? { caption: patch.caption.trim().slice(0, 2000) || null } : {}),
      ...(patch.milestone !== undefined ? { milestone: patch.milestone.trim().slice(0, 60) || null } : {}),
      ...(patch.audience && [1, 2, 3].includes(patch.audience) ? { audience: patch.audience } : {}),
      ...(patch.taken_at && !Number.isNaN(Date.parse(patch.taken_at)) ? { taken_at: new Date(patch.taken_at).toISOString() } : {}),
    })
    .eq("id", id);
  if (error) return { ok: false, error: "Changes weren't saved." };
  if (patch.audience && [2, 3].includes(patch.audience)) {
    // Fewer people can see it now: their Activity rows (with the caption preview) for this post go too.
    const admin = createAdmin();
    const { data: people } = await admin.from("profiles").select("id, role, circle");
    const rank = (p: { role: string; circle: string }) => (p.role === "parent" ? 99 : p.circle === "family" ? 3 : p.circle === "close" ? 2 : 1);
    const lost = (people ?? []).filter((p) => rank(p) < patch.audience!).map((p) => p.id);
    if (lost.length) await admin.from("notifications").delete().eq("post_id", id).in("user_id", lost);
  }
  revalidatePath("/");
  revalidatePath(`/p/${id}`);
  return { ok: true };
}

/** Parents can delete any post; anyone can delete their own (Row Level Security decides which). */
export async function deletePost(id: string): Promise<Result> {
  await actor();
  const supabase = await createClient();
  const { data: media } = await supabase.from("post_media").select("key_full, key_thumb, key_tile").eq("post_id", id);
  const { data: gone, error } = await supabase.from("posts").delete().eq("id", id).select("id");
  if (error || !gone?.length) return { ok: false, error: "The post wasn't deleted." };
  const keys = (media ?? []).flatMap((m) => [m.key_full, m.key_thumb, m.key_tile ?? ""]).filter(Boolean);
  after(() => deleteObjects([...new Set(keys)]));
  revalidatePath("/");
  return { ok: true };
}

/** Takes one photo or clip out of a post. The last one can't go: delete the post instead. */
export async function removeMedia(postId: string, mediaId: string): Promise<Result> {
  await parentActor();
  const supabase = await createClient();
  const { data: media } = await supabase.from("post_media").select("id, key_full, key_thumb, key_tile").eq("post_id", postId).order("position");
  const gone = media?.find((m) => m.id === mediaId);
  if (!media || !gone) return { ok: false, error: "That photo is already gone." };
  if (media.length < 2) return { ok: false, error: "A post needs at least one photo. Delete the post instead." };
  const { error } = await supabase.from("post_media").delete().eq("id", mediaId);
  if (error) return { ok: false, error: "The photo wasn't removed." };
  const rest = media.filter((m) => m.id !== mediaId);
  await Promise.all(rest.map((m, i) => supabase.from("post_media").update({ position: i }).eq("id", m.id)));
  after(() => deleteObjects([...new Set([gone.key_full, gone.key_thumb, gone.key_tile ?? ""].filter(Boolean))]));
  revalidatePath("/");
  revalidatePath(`/p/${postId}`);
  return { ok: true };
}

/** A parent adds a guest's waiting post, with any edits made while reviewing it. */
export async function approvePost(id: string, patch: { caption?: string; milestone?: string; audience?: number; taken_at?: string }): Promise<Result> {
  const me = await parentActor();
  const supabase = await createClient();
  const audience = patch.audience && [1, 2, 3].includes(patch.audience) ? patch.audience : 1;
  const caption = patch.caption !== undefined ? patch.caption.trim().slice(0, 2000) || null : undefined;
  const { data, error } = await supabase
    .from("posts")
    .update({
      status: "published",
      reviewed_by: me.id,
      reviewed_at: new Date().toISOString(),
      audience,
      ...(caption !== undefined ? { caption } : {}),
      ...(patch.milestone !== undefined ? { milestone: patch.milestone.trim().slice(0, 60) || null } : {}),
      ...(patch.taken_at && !Number.isNaN(Date.parse(patch.taken_at)) ? { taken_at: new Date(patch.taken_at).toISOString() } : {}),
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, author_id, caption, audience");
  if (error || !data?.length) return { ok: false, error: "That post was already reviewed." };
  const post = data[0];
  after(() => notifyApproved({ id, audience: post.audience, caption: post.caption }, post.author_id, me));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A parent decides not to add a guest's waiting post: it and its files are deleted. */
export async function declinePost(id: string): Promise<Result> {
  const me = await parentActor();
  const supabase = await createClient();
  const { data: media } = await supabase.from("post_media").select("key_full, key_thumb, key_tile").eq("post_id", id);
  const { data, error } = await supabase.from("posts").delete().eq("id", id).eq("status", "pending").select("author_id");
  if (error || !data?.length) return { ok: false, error: "That post was already reviewed." };
  const keys = (media ?? []).flatMap((m) => [m.key_full, m.key_thumb, m.key_tile ?? ""]).filter(Boolean);
  after(() => deleteObjects([...new Set(keys)]));
  after(() => notifyDeclined(data[0].author_id, me));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function loadMore(before: string) {
  const me = await actor();
  return loadFeed(me.id, before);
}

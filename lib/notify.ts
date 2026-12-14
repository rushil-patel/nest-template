import "server-only";
import { createAdmin } from "./supabase/admin";
import { pushTo } from "./push";
import { callName } from "./people";
import type { Profile } from "./types";
import { APP_NAME } from "./brand";

const rank = (p: Pick<Profile, "role" | "circle">) => (p.role === "parent" ? 99 : p.circle === "family" ? 3 : p.circle === "close" ? 2 : 1);

async function babyName() {
  const { data } = await createAdmin().from("app_settings").select("baby_name").eq("id", 1).maybeSingle();
  return data?.baby_name ?? "Baby";
}

export async function notifyNewPost(post: { id: string; audience: number; caption: string | null; count: number; videos: number }, author: Profile) {
  const admin = createAdmin();
  const { data: people } = await admin.from("profiles").select("id, role, circle").is("removed_at", null).neq("id", author.id);
  const to = (people ?? []).filter((p) => rank(p) >= post.audience).map((p) => p.id);
  if (!to.length) return;
  const preview = post.caption?.slice(0, 140) ?? null;
  await admin.from("notifications").insert(to.map((user_id) => ({ user_id, type: "post", post_id: post.id, actor_id: author.id, preview })));
  const photos = post.count - post.videos;
  const what =
    post.videos && photos ? `${post.count} new moments` : post.videos ? (post.videos === 1 ? "a new video" : `${post.videos} new videos`) : photos === 1 ? "a new photo" : `${photos} new photos`;
  await pushTo(to, {
    title: await babyName(),
    body: preview ? `${callName(author)} shared ${what}: ${preview}` : `${callName(author)} shared ${what}`,
    url: `/p/${post.id}`,
    tag: `post-${post.id}`,
  });
}

/** Comments and hearts go to the parents (and, for comments, the post's earlier commenters). */
export async function notifyReaction(kind: "comment" | "reaction", postId: string, actor: Profile, preview?: string) {
  const admin = createAdmin();
  const { data: parents } = await admin.from("profiles").select("id").eq("role", "parent").is("removed_at", null);
  const ids = new Set((parents ?? []).map((p) => p.id));
  if (kind === "comment") {
    const { data: earlier } = await admin.from("comments").select("user_id").eq("post_id", postId).is("deleted_at", null);
    earlier?.forEach((c) => ids.add(c.user_id));
  }
  ids.delete(actor.id);
  const to = [...ids];
  if (!to.length) return;
  if (kind === "reaction") {
    // One unread heart notification per person per post is enough.
    await admin.from("notifications").delete().eq("type", "reaction").eq("post_id", postId).eq("actor_id", actor.id).is("read_at", null);
  }
  await admin.from("notifications").insert(to.map((user_id) => ({ user_id, type: kind, post_id: postId, actor_id: actor.id, preview: preview ?? null })));
  if (kind === "comment") {
    await pushTo(to, { title: callName(actor), body: preview ?? "Left a comment", url: `/p/${postId}#comments`, tag: `comments-${postId}` });
  }
}

function photosLine(count: number, videos: number) {
  const photos = count - videos;
  if (videos && photos) return `${count} moments`;
  if (videos) return videos === 1 ? "a video" : `${videos} videos`;
  return photos === 1 ? "a photo" : `${photos} photos`;
}

/** A guest shared something: both parents get a push and a "to review" entry. */
export async function notifyReview(post: { id: string; count: number; videos: number }, author: Profile) {
  const admin = createAdmin();
  const { data: parents } = await admin.from("profiles").select("id").eq("role", "parent").is("removed_at", null);
  const to = (parents ?? []).map((p) => p.id);
  if (!to.length) return;
  await admin.from("notifications").insert(to.map((user_id) => ({ user_id, type: "review", post_id: post.id, actor_id: author.id, preview: null })));
  await pushTo(to, { title: "To review", body: `${callName(author)} shared ${photosLine(post.count, post.videos)} for you to review`, url: `/p/${post.id}`, tag: `review-${post.id}` });
}

/**
 * A parent added a guest's post: the guest hears about it, everyone else who can see it gets a quiet
 * Activity entry (no push).
 */
export async function notifyApproved(post: { id: string; audience: number; caption: string | null }, authorId: string, approver: Profile) {
  const admin = createAdmin();
  await admin.from("notifications").delete().eq("type", "review").eq("post_id", post.id);
  await admin.from("notifications").insert({ user_id: authorId, type: "approved", post_id: post.id, actor_id: approver.id, preview: null });
  const { data: people } = await admin.from("profiles").select("id, role, circle").is("removed_at", null).neq("id", authorId).neq("id", approver.id);
  const quiet = (people ?? []).filter((p) => rank(p) >= post.audience).map((p) => p.id);
  if (quiet.length) await admin.from("notifications").insert(quiet.map((user_id) => ({ user_id, type: "post", post_id: post.id, actor_id: authorId, preview: post.caption?.slice(0, 140) ?? null })));
  await pushTo([authorId], { title: await babyName(), body: `${callName(approver)} added your photos to ${APP_NAME}`, url: `/p/${post.id}`, tag: `approved-${post.id}` });
}

/** A parent didn't add a guest's post. A plain note in their Activity, no reason and no push. */
export async function notifyDeclined(authorId: string, approver: Profile) {
  await createAdmin().from("notifications").insert({ user_id: authorId, type: "declined", post_id: null, actor_id: approver.id, preview: null });
}

/** Someone sealed a letter: the parents get a quiet Activity entry and a push. Never what it says. */
export async function notifyLetter(occasion: string, author: Profile) {
  const admin = createAdmin();
  const { data: parents } = await admin.from("profiles").select("id").eq("role", "parent").is("removed_at", null).neq("id", author.id);
  const to = (parents ?? []).map((p) => p.id);
  if (!to.length) return;
  await admin.from("notifications").insert(to.map((user_id) => ({ user_id, type: "letter", post_id: null, actor_id: author.id, preview: occasion })));
  await pushTo(to, { title: await babyName(), body: `${callName(author)} sealed a letter for ${await babyName()}: ${occasion}`, url: "/letters", tag: `letter-${author.id}` });
}

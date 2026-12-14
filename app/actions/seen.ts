"use server";

import { createClient } from "@/lib/supabase/server";
import { actor, parentActor } from "@/lib/auth";
import { callName } from "@/lib/people";
import { isCustomId } from "@/lib/stickers";

/**
 * Note that the signed-in guest has looked at these moments. Parents aren't tracked. Row Level Security only
 * lets someone record themselves, on published moments they can see; repeats are ignored.
 */
export async function markSeen(postIds: string[]) {
  const me = await actor();
  if (me.role === "parent") return;
  const ids = [...new Set(postIds)].filter(isCustomId).slice(0, 50);
  if (!ids.length) return;
  const supabase = await createClient();
  // Your own moments don't count.
  const { data: theirs } = await supabase.from("posts").select("id").in("id", ids).neq("author_id", me.id);
  if (!theirs?.length) return;
  await supabase.from("post_views").upsert(
    theirs.map((p) => ({ post_id: p.id, user_id: me.id })),
    { onConflict: "post_id,user_id", ignoreDuplicates: true },
  );
}

/** For a parent: the guests who can see this moment but haven't looked yet. */
export async function notYetSeen(postId: string): Promise<string[]> {
  await parentActor();
  if (!isCustomId(postId)) return [];
  const supabase = await createClient();
  const [{ data: post }, { data: people }, { data: views }] = await Promise.all([
    supabase.from("posts").select("audience, author_id").eq("id", postId).maybeSingle(),
    supabase.from("profiles").select("id, display_name, nickname, circle").eq("role", "member").is("removed_at", null),
    supabase.from("post_views").select("user_id").eq("post_id", postId),
  ]);
  if (!post) return [];
  const rank = { friends: 1, close: 2, family: 3 } as const;
  const seen = new Set((views ?? []).map((v) => v.user_id));
  return (people ?? [])
    .filter((p) => p.id !== post.author_id && rank[p.circle as keyof typeof rank] >= post.audience && !seen.has(p.id))
    .map((p) => callName(p))
    .sort((a, b) => a.localeCompare(b));
}

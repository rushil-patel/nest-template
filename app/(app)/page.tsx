import { getUserId, requireMe } from "@/lib/auth";
import { loadFeed, loadPending, loadSettings } from "@/lib/feed";
import { createClient } from "@/lib/supabase/server";
import { Feed } from "@/components/Feed";

export default async function Home({ searchParams }: { searchParams: Promise<{ posted?: string }> }) {
  // The profile, the feed, waiting posts and the settings load side by side (they only need the verified user id).
  const id = (await getUserId()) ?? "";
  const supabase = await createClient();
  const [me, { posts, more }, pending, settings, { posted }, { data: parents }] = await Promise.all([
    requireMe(),
    loadFeed(id),
    loadPending(id),
    loadSettings(),
    searchParams,
    supabase.from("profiles").select("display_name, nickname").eq("role", "parent").is("removed_at", null).order("created_at"),
  ]);
  const reviewers = (parents ?? []).map((p) => p.display_name.split(" ")[0]).join(" and ") || "the parents";
  return (
    <Feed
      initial={posts}
      more={more}
      pending={pending}
      reviewers={reviewers}
      babyName={settings.baby_name}
      birth={settings.birth_date}
      isParent={me.role === "parent"}
      highlight={posted}
    />
  );
}

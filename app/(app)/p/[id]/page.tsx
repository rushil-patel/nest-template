import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { loadComments, loadPost, loadSettings } from "@/lib/feed";
import { PostView } from "./PostView";

export const metadata: Metadata = { title: "Moment" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await requireMe();
  const [post, comments, settings] = await Promise.all([loadPost(me.id, id), loadComments(me.id, id), loadSettings()]);
  if (!post) notFound();
  return <PostView post={post} comments={comments} birth={settings.birth_date} babyName={settings.baby_name} isParent={me.role === "parent"} meId={me.id} />;
}

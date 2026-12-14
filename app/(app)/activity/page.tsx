import type { Metadata } from "next";
import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signMany } from "@/lib/media";
import { callName } from "@/lib/people";
import { timeAgo } from "@/lib/time";
import { Avatar } from "@/components/Avatar";
import { EmptyState, Stagger } from "@/components/lp";
import { MarkRead } from "./MarkRead";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Activity" };

type Thumbs = { post_media: { key_thumb: string; position: number }[] } | null;
type Person = { display_name: string; nickname: string | null; avatar_key: string | null } | null;
type Row = {
  id: string;
  type: "post" | "comment" | "reaction" | "review" | "approved" | "declined" | "letter";
  post_id: string | null;
  preview: string | null;
  created_at: string;
  read_at: string | null;
  actor: Person;
  post: Thumbs;
};
type Item = Row & { mine: boolean };

const media = "post_media ( key_thumb, position )";

export default async function Activity() {
  const me = await requireMe();
  const supabase = await createClient();
  // What others did that concerns you, plus what you did yourself, newest first.
  const [{ data }, { data: myPosts }, { data: myComments }, { data: myHearts }] = await Promise.all([
    supabase
      .from("notifications")
      .select(`id, type, post_id, preview, created_at, read_at, actor:profiles!notifications_actor_id_fkey ( display_name, nickname, avatar_key ), post:posts ( ${media} )`)
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("posts").select(`id, caption, created_at, ${media}`).eq("author_id", me.id).eq("status", "published").order("created_at", { ascending: false }).limit(20),
    supabase.from("comments").select(`id, post_id, body, created_at, post:posts ( ${media} )`).eq("user_id", me.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(20),
    supabase.from("reactions").select(`post_id, created_at, post:posts ( ${media} )`).eq("user_id", me.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const self: Person = { display_name: me.display_name, nickname: me.nickname, avatar_key: me.avatar_key };
  const own = (type: Item["type"], id: string, post_id: string, preview: string | null, created_at: string, post: Thumbs): Item => ({ id, type, post_id, preview, created_at, read_at: created_at, actor: self, post, mine: true });
  const rows: Item[] = [
    ...((data ?? []) as unknown as Row[]).map((r) => ({ ...r, mine: false })),
    ...(myPosts ?? []).map((p) => own("post", `p-${p.id}`, p.id, p.caption, p.created_at, { post_media: p.post_media })),
    ...((myComments ?? []) as unknown as { id: string; post_id: string; body: string; created_at: string; post: Thumbs }[]).map((c) => own("comment", `c-${c.id}`, c.post_id, c.body, c.created_at, c.post)),
    ...((myHearts ?? []) as unknown as { post_id: string; created_at: string; post: Thumbs }[]).map((h) => own("reaction", `h-${h.post_id}`, h.post_id, null, h.created_at, h.post)),
  ]
    .sort((x, y) => y.created_at.localeCompare(x.created_at))
    .slice(0, 60);
  const thumbOf = (r: Item) => [...(r.post?.post_media ?? [])].sort((a, b) => a.position - b.position)[0]?.key_thumb ?? "";
  const urls = await signMany(rows.flatMap((r) => [r.actor?.avatar_key ?? "", thumbOf(r)]));
  const unread = rows.some((r) => !r.read_at);

  const text = (r: Item) => {
    const who = r.mine ? "You" : r.actor ? callName(r.actor) : "Someone";
    if (r.type === "post") return { who, what: r.preview ? `shared: ${r.preview}` : "shared new photos" };
    if (r.type === "comment") return { who, what: `commented: ${r.preview ?? ""}` };
    if (r.type === "review") return { who, what: "shared photos for you to review" };
    if (r.type === "approved") return { who, what: `added your photos to ${APP_NAME}` };
    if (r.type === "declined") return { who, what: "didn't add your photos this time" };
    if (r.type === "letter") return { who, what: `sealed a letter: ${r.preview ?? ""}` };
    return { who, what: "put a sticker on a moment" };
  };

  return (
    <main className="pt-safe mx-auto max-w-md px-4">
      <header className="pt-12 pb-6">
        <h1 className="t-display-lg">Activity</h1>
      </header>
      {unread && <MarkRead />}
      {rows.length === 0 ? (
        <EmptyState art="notes" title="Nothing new yet" body="New moments, comments and stickers from everyone will show up here." className="mt-4" />
      ) : (
        <Stagger as="ul">
          {rows.map((r) => {
            const t = text(r);
            const thumb = urls.get(thumbOf(r));
            return (
              <Link
                  key={r.id} href={r.type === "letter" ? "/letters" : r.post_id ? `/p/${r.post_id}${r.type === "comment" ? "#comments" : ""}` : "/"} className="flex items-center gap-3 py-3">
                  <span className="relative">
                    <Avatar name={r.actor?.display_name ?? "?"} src={r.actor?.avatar_key ? urls.get(r.actor.avatar_key) : null} size={44} />
                    {!r.read_at && <span aria-label="New" className="absolute -top-0.5 -left-0.5 size-3.5 rounded-full border-2 border-paper bg-coral" />}
                  </span>
                  <span className="t-body min-w-0 flex-1">
                    <span className="line-clamp-2">
                      <span className="font-semibold">{t.who}</span> {t.what}
                    </span>
                    <span className="t-meta block text-ink-muted">{timeAgo(r.created_at)}</span>
                  </span>
                  {thumb && <img src={thumb} alt="" className="size-12 shrink-0 rounded-[4px] border-[3px] border-mat object-cover shadow-[var(--shadow-sticker)]" />}
              </Link>
            );
          })}
        </Stagger>
      )}
    </main>
  );
}

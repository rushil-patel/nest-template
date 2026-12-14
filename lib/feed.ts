import "server-only";
import { createClient } from "./supabase/server";
import { signMany } from "./media";
import { callName } from "./people";
import type { Comment, FeedPost, GalleryItem, Person, StickerCount } from "./types";
import type { CustomSticker } from "./stickers";
import type { Portrait } from "./portraits";

const PAGE = 12;

const SELECT = `
  id, caption, milestone, taken_at, audience, status,
  author:profiles!posts_author_id_fkey ( id, display_name, nickname, relationship, role, avatar_key ),
  post_media ( id, kind, key_full, key_thumb, width, height, duration_s, thumbhash, position ),
  reactions ( user_id, sticker, created_at, user:profiles!reactions_user_id_fkey ( display_name, nickname ) ),
  comments ( count ),
  post_views ( user_id, seen_at, viewer:profiles!post_views_user_id_fkey ( display_name, nickname, role ) )
`;

type Row = {
  id: string;
  caption: string | null;
  milestone: string | null;
  taken_at: string;
  audience: number;
  status: "pending" | "published";
  author: { id: string; display_name: string; nickname: string | null; relationship: string | null; role: "parent" | "member"; avatar_key: string | null };
  post_media: { id: string; kind: "photo" | "video"; key_full: string; key_thumb: string; width: number; height: number; duration_s: number | null; thumbhash: string | null; position: number }[];
  reactions: { user_id: string; sticker: string; created_at: string; user: { display_name: string; nickname: string | null } | null }[];
  comments: { count: number }[];
  /** Parents get everyone's views; anyone else only their own (Row Level Security). */
  post_views: { user_id: string; seen_at: string; viewer: { display_name: string; nickname: string | null; role: "parent" | "member" } | null }[];
};

async function shape(rows: Row[], me: string, parent: boolean): Promise<FeedPost[]> {
  const urls = await signMany(
    rows.flatMap((r) => [r.author.avatar_key ?? "", ...r.post_media.flatMap((m) => [m.key_thumb, m.key_full])]),
  );
  return rows.map((r) => {
    const reactions = [...r.reactions].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      id: r.id,
      caption: r.caption,
      milestone: r.milestone,
      taken_at: r.taken_at,
      audience: r.audience,
      status: r.status,
      author: personFrom(r.author, urls),
      media: [...r.post_media]
        .sort((a, b) => a.position - b.position)
        .map((m) => ({
          id: m.id,
          kind: m.kind,
          width: m.width,
          height: m.height,
          duration_s: m.duration_s,
          thumbhash: m.thumbhash,
          position: m.position,
          thumb: urls.get(m.key_thumb)!,
          full: urls.get(m.key_full)!,
        })),
      stickers: countStickers(reactions, me),
      stickerBy: [
        ...(reactions.some((x) => x.user_id === me) ? ["You"] : []),
        ...new Set(reactions.filter((x) => x.user && x.user_id !== me).map((x) => callName(x.user!))),
      ],
      comments: r.comments[0]?.count ?? 0,
      // Guests who've looked, most recent first. Parents and the moment's own author aren't listed.
      seenBy: parent
        ? [...r.post_views]
            .filter((v) => v.viewer && v.viewer.role !== "parent" && v.user_id !== r.author.id)
            .sort((a, b) => b.seen_at.localeCompare(a.seen_at))
            .map((v) => ({ id: v.user_id, name: callName(v.viewer!), at: v.seen_at }))
        : null,
    };
  });
}

/** One entry per sticker, oldest first, so new stickers join the end of the row instead of reshuffling it. */
function countStickers(reactions: { user_id: string; sticker: string; created_at: string }[], me: string): StickerCount[] {
  const by = new Map<string, StickerCount>();
  for (const r of [...reactions].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const s = by.get(r.sticker) ?? { id: r.sticker, count: 0, mine: false };
    s.count++;
    if (r.user_id === me) s.mine = true;
    by.set(r.sticker, s);
  }
  return [...by.values()];
}

function personFrom(a: Row["author"], urls: Map<string, string>): Person {
  return {
    id: a.id,
    display_name: a.display_name,
    nickname: a.nickname,
    relationship: a.relationship,
    role: a.role,
    avatar: a.avatar_key ? urls.get(a.avatar_key) ?? null : null,
  };
}

async function amParent(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.rpc("is_parent");
  return data === true;
}

export async function loadFeed(me: string, before?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("posts")
    .select(SELECT)
    .is("comments.deleted_at", null)
    .eq("status", "published")
    .order("taken_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE + 1);
  if (before) q = q.lt("taken_at", before);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];
  const posts = await shape(rows.slice(0, PAGE), me, await amParent(supabase));
  return { posts, more: rows.length > PAGE };
}

export async function loadPost(me: string, id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("posts").select(SELECT).is("comments.deleted_at", null).eq("id", id).maybeSingle();
  if (!data) return null;
  return (await shape([data as unknown as Row], me, await amParent(supabase)))[0];
}

export async function loadComments(me: string, postId: string): Promise<Comment[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("comments")
    .select("id, body, created_at, user_id, author:profiles!comments_user_id_fkey ( id, display_name, nickname, relationship, role, avatar_key )")
    .eq("post_id", postId)
    .is("deleted_at", null)
    .order("created_at");
  const rows = (data ?? []) as unknown as { id: string; body: string; created_at: string; user_id: string; author: Row["author"] }[];
  const urls = await signMany(rows.map((r) => r.author.avatar_key ?? ""));
  return rows.map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, author: personFrom(r.author, urls), mine: r.user_id === me }));
}

export async function loadSettings() {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("baby_name, birth_date, cover_key").eq("id", 1).maybeSingle();
  return data ?? { baby_name: "Baby", birth_date: null, cover_key: null };
}

/**
 * Every photo and clip, newest first, for the zoomed-out gallery. Only what a tile needs: no hearts,
 * comments or people. Row Level Security still decides which moments this person can see.
 */
export async function loadGallery(): Promise<GalleryItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .select("id, taken_at, milestone, post_media ( id, kind, key_full, key_thumb, key_tile, width, height, duration_s, thumbhash, position )")
    .eq("status", "published")
    .order("taken_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(2000);
  if (error) throw error;
  const rows = (data ?? []) as unknown as (Pick<Row, "id" | "taken_at" | "milestone"> & { post_media: (Row["post_media"][number] & { key_tile: string | null })[] })[];
  const urls = await signMany(rows.flatMap((r) => r.post_media.flatMap((m) => [m.key_thumb, m.key_full, m.key_tile ?? ""])));
  return rows.flatMap((r) =>
    [...r.post_media]
      .sort((a, b) => a.position - b.position)
      .map((m) => ({
        id: m.id,
        kind: m.kind,
        width: m.width,
        height: m.height,
        duration_s: m.duration_s,
        thumbhash: m.thumbhash,
        position: m.position,
        thumb: urls.get(m.key_thumb)!,
        full: urls.get(m.key_full)!,
        postId: r.id,
        taken_at: r.taken_at,
        milestone: r.milestone,
        // The small gallery image; until it's made, the regular thumbnail.
        tile: urls.get(m.key_tile ?? m.key_thumb) ?? urls.get(m.key_thumb)!,
      })),
  );
}

/**
 * Posts waiting for review, oldest first. Row Level Security decides whose: parents get every waiting post,
 * a guest only their own.
 */
export async function loadPending(me: string): Promise<FeedPost[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("posts").select(SELECT).is("comments.deleted_at", null).eq("status", "pending").order("created_at").limit(30);
  return shape((data ?? []) as unknown as Row[], me, false);
}

/** The family sticker book (removed ones too, so stickers already on moments still draw). */
export async function loadStickerBook(): Promise<CustomSticker[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("stickers").select("id, kind, px, words, tone, shape, strokes, created_by, removed_at").order("created_at").limit(1000);
  return (data ?? []).map(({ removed_at, ...s }) => ({ ...s, removed: !!removed_at }) as CustomSticker);
}

/** The monthly portraits this person can see, in order. A portrait whose photo they can't see is left out. */
export async function loadPortraits(): Promise<Portrait[]> {
  const supabase = await createClient();
  const { data: rows } = await supabase.from("portraits").select("month, media_id").order("month");
  if (!rows?.length) return [];
  const { data: media } = await supabase
    .from("post_media")
    .select("id, key_full, key_thumb, width, height, thumbhash, post:posts ( taken_at )")
    .in("id", rows.map((r) => r.media_id));
  const byId = new Map(((media ?? []) as unknown as { id: string; key_full: string; key_thumb: string; width: number; height: number; thumbhash: string | null; post: { taken_at: string } | null }[]).map((m) => [m.id, m]));
  const urls = await signMany([...byId.values()].flatMap((m) => [m.key_full, m.key_thumb]));
  return rows.flatMap((r) => {
    const m = byId.get(r.media_id);
    if (!m?.post) return [];
    return [{ month: r.month, mediaId: m.id, full: urls.get(m.key_full)!, thumb: urls.get(m.key_thumb)!, width: m.width, height: m.height, takenAt: m.post.taken_at, thumbhash: m.thumbhash }];
  });
}

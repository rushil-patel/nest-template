import "server-only";
import { createAdmin } from "@/lib/supabase/admin";
import { signMany } from "@/lib/media";
import { callName } from "@/lib/people";
import { timeZone } from "./brand";

export type ExportFile = { name: string; url: string; at: string };
export type ExportMonth = { key: string; label: string; files: ExportFile[]; moments: unknown[] };

const pad = (n: number) => String(n).padStart(2, "0");

/** A file name that sorts by time and says what it is: "2026-12-12 1016 Napping on my shoulder (2).jpg". */
function fileName(at: Date, caption: string | null, n: number, of: number, ext: string) {
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}`;
  const words = (caption ?? "")
    .split("\n")[0]
    .replace(/[\\/:*?"<>|#%{}^~[\]`]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .replace(/[\s.,;!?-]+$/, "");
  return `${day} ${time}${words ? ` ${words}` : ""}${of > 1 ? ` (${n})` : ""}.${ext}`;
}

/**
 * Everything in Nest, month by month: signed links to each full-size photo and clip, plus the words that go
 * with them (captions, milestones, who posted, comments). Times are in the family's time zone (APP_TIME_ZONE).
 */
export async function loadExport(): Promise<ExportMonth[]> {
  const admin = createAdmin();
  const tz = timeZone();
  const rows: {
    id: string;
    caption: string | null;
    milestone: string | null;
    taken_at: string;
    audience: number;
    author: { display_name: string; nickname: string | null } | null;
    post_media: { key_full: string; kind: string; position: number }[];
    comments: { body: string; created_at: string; deleted_at: string | null; author: { display_name: string; nickname: string | null } | null }[];
    reactions: { user_id: string }[];
  }[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await admin
      .from("posts")
      .select(
        "id, caption, milestone, taken_at, audience, author:profiles!posts_author_id_fkey ( display_name, nickname ), post_media ( key_full, kind, position ), comments ( body, created_at, deleted_at, author:profiles!comments_user_id_fkey ( display_name, nickname ) ), reactions ( user_id )",
      )
      .eq("status", "published")
      .order("taken_at")
      .range(from, from + 499);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as typeof rows));
    if (!data || data.length < 500) break;
  }

  const urls = await signMany(rows.flatMap((r) => r.post_media.map((m) => m.key_full)));
  const local = (iso: string) => new Date(new Date(iso).toLocaleString("en-US", { timeZone: tz }));
  const months = new Map<string, ExportMonth>();
  const used = new Set<string>();

  for (const r of rows) {
    const at = local(r.taken_at);
    const key = `${at.getFullYear()}-${pad(at.getMonth() + 1)}`;
    let month = months.get(key);
    if (!month) {
      month = { key, label: at.toLocaleDateString("en-US", { month: "long", year: "numeric" }), files: [], moments: [] };
      months.set(key, month);
    }
    const media = [...r.post_media].sort((a, b) => a.position - b.position);
    const names: string[] = [];
    media.forEach((m, i) => {
      const ext = m.key_full.split(".").pop() || (m.kind === "video" ? "mp4" : "jpg");
      const base = `${key}/${fileName(at, r.caption, i + 1, media.length, ext)}`;
      let name = base;
      for (let k = 2; used.has(name); k++) name = base.replace(/(\.\w+)$/, ` ${k}$1`);
      used.add(name);
      names.push(name);
      month.files.push({ name, url: urls.get(m.key_full)!, at: r.taken_at });
    });
    month.moments.push({
      when: r.taken_at,
      caption: r.caption,
      milestone: r.milestone,
      shared_by: r.author ? callName(r.author) : null,
      seen_by: ["", "Everyone", "Close circle and family", "Family"][r.audience],
      files: names,
      stickers: r.reactions.length,
      comments: r.comments.filter((c) => !c.deleted_at).map((c) => ({ by: c.author ? callName(c.author) : null, when: c.created_at, text: c.body })),
    });
  }
  return [...months.values()].reverse();
}

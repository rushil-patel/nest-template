import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { createAdmin } from "./supabase/admin";
import { getObject, signGet } from "./media";
import { sendMail } from "./mail";
import { callName } from "./people";
import { todayIn } from "./letters";
import { APP_NAME, timeZone } from "./brand";

/*
  The Sunday letter: for each guest who wants it, up to three moments from the week that they can see and
  haven't looked at yet, best first (most stickers and comments). Nobody with nothing new gets one, so anyone
  who's been keeping up in the app is skipped.

  Nothing goes out on its own. Sunday's job prepares the week's draft and tells the parents; one of them
  reviews it and sends it (or skips the week). digest_log makes sure nobody gets the same week twice.
*/

const MAX = 3;
const RANK = { friends: 1, close: 2, family: 3 } as const;
/** An unsent draft lapses after this long, so last week's moments don't arrive mid-week. */
export const DRAFT_DAYS = 3;

/** Signs an unsubscribe link, so it works without signing in but only for that person. */
export function unsubscribeToken(userId: string) {
  return createHmac("sha256", process.env.CRON_SECRET!).update(`weekly-email:${userId}`).digest("base64url").slice(0, 32);
}
export function checkUnsubscribe(userId: string, token: string) {
  const want = Buffer.from(unsubscribeToken(userId));
  const got = Buffer.from(token);
  return /^[0-9a-f-]{36}$/.test(userId) && got.length === want.length && timingSafeEqual(got, want);
}

type PostRow = {
  id: string;
  caption: string | null;
  milestone: string | null;
  taken_at: string;
  audience: number;
  author_id: string;
  author: { display_name: string; nickname: string | null } | null;
  post_media: { key_thumb: string; position: number; kind: "photo" | "video" }[];
  reactions: { count: number }[];
  comments: { count: number }[];
};

export type Draft = {
  week_of: string;
  since: string;
  prepared_at: string;
  sent_at: string | null;
  sent_by: string | null;
  sent_count: number;
  failed_count: number;
  skipped_at: string | null;
  skipped_by: string | null;
};

type Letter = { id: string; name: string; to: string; picks: PostRow[] };
export type Plan = { baby: string; letters: Letter[] };

/** Sunday: make this week's draft (once). Returns it with who would get a letter. */
export async function prepareDraft() {
  const admin = createAdmin();
  const weekOf = todayIn(timeZone());
  const { error } = await admin.from("digest_drafts").insert({ week_of: weekOf, since: new Date(Date.now() - 7 * 864e5).toISOString() });
  const { data } = await admin.from("digest_drafts").select("*").eq("week_of", weekOf).single();
  const draft = data as Draft;
  // created is false when the job runs twice in a day, so the parents only hear about it once.
  return { draft, created: !error, plan: await planDraft(draft) };
}

/** The most recent draft, if there's one from the past week. */
export async function currentDraft(): Promise<Draft | null> {
  const { data } = await createAdmin().from("digest_drafts").select("*").gte("prepared_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("week_of", { ascending: false }).limit(1).maybeSingle();
  return (data as Draft) ?? null;
}

export function lapsed(d: Draft) {
  return Date.now() - new Date(d.prepared_at).getTime() > DRAFT_DAYS * 864e5;
}

/**
 * Who would get a letter for this draft, and which moments, as of right now: anyone who has caught up since
 * Sunday drops off, and anyone already sent this week's is left out.
 */
export async function planDraft(draft: Pick<Draft, "week_of" | "since">): Promise<Plan> {
  const admin = createAdmin();
  const [{ data: settings }, { data: posts }, { data: people }, { data: done }] = await Promise.all([
    admin.from("app_settings").select("baby_name").eq("id", 1).maybeSingle(),
    admin
      .from("posts")
      .select("id, caption, milestone, taken_at, audience, author_id, author:profiles!posts_author_id_fkey ( display_name, nickname ), post_media ( key_thumb, position, kind ), reactions ( count ), comments ( count )")
      .eq("status", "published")
      .gte("created_at", draft.since)
      .is("comments.deleted_at", null),
    admin.from("profiles").select("id, display_name, nickname, circle").eq("role", "member").eq("weekly_email", true).is("removed_at", null),
    admin.from("digest_log").select("user_id").eq("week_of", draft.week_of),
  ]);
  const baby = settings?.baby_name ?? "the baby";
  const week = (posts ?? []) as unknown as PostRow[];
  if (!week.length) return { baby, letters: [] };

  const { data: views } = await admin.from("post_views").select("post_id, user_id").in("post_id", week.map((p) => p.id));
  const seen = new Set((views ?? []).map((v) => `${v.user_id}:${v.post_id}`));
  const already = new Set((done ?? []).map((d) => d.user_id));
  const emails = await emailsById(admin);
  const score = (p: PostRow) => (p.reactions[0]?.count ?? 0) + 2 * (p.comments[0]?.count ?? 0);

  const letters: Letter[] = [];
  for (const person of people ?? []) {
    const to = emails.get(person.id);
    if (!to || already.has(person.id)) continue;
    const rank = RANK[person.circle as keyof typeof RANK] ?? 1;
    const picks = week
      .filter((p) => p.audience <= rank && p.author_id !== person.id && !seen.has(`${person.id}:${p.id}`))
      .sort((a, b) => score(b) - score(a) || b.taken_at.localeCompare(a.taken_at))
      .slice(0, MAX);
    if (picks.length) letters.push({ id: person.id, name: callName(person), to, picks });
  }
  letters.sort((a, b) => a.name.localeCompare(b.name));
  return { baby, letters };
}

const firstThumb = (p: PostRow) => [...p.post_media].sort((a, b) => a.position - b.position)[0]?.key_thumb ?? null;

/** For the parents' review: one person's letter as it will look, with pictures from storage. */
export async function previewLetter(plan: Plan, personId: string) {
  const letter = plan.letters.find((l) => l.id === personId);
  if (!letter) return null;
  const app = appUrl();
  const srcs = await Promise.all(letter.picks.map((p) => (firstThumb(p) ? signGet(firstThumb(p)!) : null)));
  return render({ name: letter.name, baby: plan.baby, app, stop: `${app}/me`, picks: letter.picks, srcs });
}

/** Sends the draft's letters. Call only after a parent has chosen to send, and the draft was claimed. */
export async function sendDraft(draft: Pick<Draft, "week_of" | "since">) {
  const admin = createAdmin();
  const plan = await planDraft(draft);
  const app = appUrl();
  const pictures = new Map<string, Promise<Buffer | null>>();
  let sent = 0;
  let failed = 0;
  for (const letter of plan.letters) {
    // Claim the person first, so nobody can get the same week twice.
    const { error: claimed } = await admin.from("digest_log").insert({ user_id: letter.id, week_of: draft.week_of, posts: letter.picks.map((p) => p.id) });
    if (claimed) continue;
    try {
      const images = await Promise.all(
        letter.picks.map((p) => {
          const key = firstThumb(p);
          if (!key) return null;
          if (!pictures.has(key)) pictures.set(key, picture(key));
          return pictures.get(key)!;
        }),
      );
      const token = unsubscribeToken(letter.id);
      const stop = `${app}/unsubscribe?u=${letter.id}&t=${token}`;
      await sendMail({
        to: letter.to,
        subject: `This week with ${plan.baby}`,
        html: render({ name: letter.name, baby: plan.baby, app, stop, picks: letter.picks, srcs: images.map((img, i) => (img ? `cid:moment-${i + 1}@nest` : null)) }),
        text: renderText({ name: letter.name, baby: plan.baby, app, stop, picks: letter.picks }),
        headers: { "List-Unsubscribe": `<${app}/api/unsubscribe?u=${letter.id}&t=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        attachments: images.flatMap((img, i) => (img ? [{ filename: `moment-${i + 1}.jpg`, content: img, contentType: "image/jpeg", cid: `moment-${i + 1}@nest` }] : [])),
      });
      sent++;
    } catch (e) {
      console.error("weekly email failed", letter.id, e);
      await admin.from("digest_log").delete().eq("user_id", letter.id).eq("week_of", draft.week_of);
      failed++;
    }
  }
  return { sent, failed };
}

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");

async function emailsById(admin: ReturnType<typeof createAdmin>) {
  const map = new Map<string, string>();
  for (let page = 1; page < 20; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    for (const u of data?.users ?? []) if (u.email) map.set(u.id, u.email);
    if (!data || data.users.length < 200) break;
  }
  return map;
}

/** A small JPEG of the moment's first photo: email apps don't all show WebP, and attached pictures never expire. */
async function picture(key: string) {
  try {
    return await sharp(await getObject(key)).rotate().resize({ width: 560, height: 700, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: timeZone() });
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const intro = (n: number, baby: string) => (n === 1 ? `Here's a moment of ${baby} you haven't seen yet.` : `Here are ${n} moments of ${baby} you haven't seen yet.`);

type View = { name: string; baby: string; app: string; stop: string; picks: PostRow[] };

function render({ name, baby, app, stop, picks, srcs }: View & { srcs: (string | null)[] }) {
  const ink = "#2d2a32";
  const muted = "#6b6470";
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const cards = picks
    .map((p, i) => {
      const by = p.author ? callName(p.author) : "";
      const img = srcs[i]
        ? `<img src="${esc(srcs[i]!)}" width="472" alt="${esc(p.caption || `A moment of ${baby}`)}" style="display:block;width:100%;max-width:472px;height:auto;border:0;border-radius:2px;">`
        : "";
      return `
      <tr><td style="padding:0 0 28px;">
        <a href="${app}/p/${p.id}" style="text-decoration:none;color:${ink};display:block;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:2px solid ${ink};border-radius:4px;">
            <tr><td style="padding:12px 12px 0;">${img}</td></tr>
            <tr><td style="padding:12px 14px 14px;font-family:${font};">
              ${p.milestone ? `<div style="display:inline-block;background:#ff6b4a;color:#ffffff;font-size:13px;font-weight:700;border-radius:999px;padding:3px 10px;margin-bottom:8px;">${esc(p.milestone)}</div>` : ""}
              ${p.caption ? `<div style="font-size:17px;line-height:1.4;color:${ink};margin-bottom:6px;">${esc(p.caption).replace(/\n/g, "<br>")}</div>` : ""}
              <div style="font-size:13px;color:${muted};">${esc(day(p.taken_at))}${by ? ` &middot; from ${esc(by)}` : ""}</div>
            </td></tr>
          </table>
        </a>
      </td></tr>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>This week with ${esc(baby)}</title></head>
<body style="margin:0;padding:0;background:#fbf6ec;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(intro(picks.length, baby))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf6ec;"><tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:500px;">
    <tr><td style="font-family:${font};padding:0 0 24px;">
      <div style="font-size:28px;font-weight:800;color:${ink};letter-spacing:-0.5px;margin-bottom:10px;">This week with ${esc(baby)}</div>
      <div style="font-size:17px;line-height:1.45;color:${ink};">Hi ${esc(name)}, ${esc(lowerFirst(intro(picks.length, baby)))}</div>
    </td></tr>
    ${cards}
    <tr><td align="center" style="padding:4px 0 32px;">
      <a href="${app}/" style="display:inline-block;background:#ff6b4a;color:${ink};font-family:${font};font-size:17px;font-weight:700;text-decoration:none;border:2px solid ${ink};border-radius:999px;padding:13px 30px;">Open ${esc(APP_NAME)}</a>
    </td></tr>
    <tr><td style="font-family:${font};font-size:13px;line-height:1.5;color:${muted};text-align:center;">
      ${esc(APP_NAME)} sends this on Sundays when there's something you haven't seen.<br>
      <a href="${stop}" style="color:${muted};">Stop these emails</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function renderText({ name, baby, app, stop, picks }: View) {
  const lines = picks.map((p) => `${p.milestone ? `${p.milestone}: ` : ""}${p.caption || "A new moment"} (${day(p.taken_at)})\n${app}/p/${p.id}`);
  return `This week with ${baby}\n\nHi ${name}, ${lowerFirst(intro(picks.length, baby))}\n\n${lines.join("\n\n")}\n\nOpen ${APP_NAME}: ${app}/\n\nStop these emails: ${stop}\n`;
}

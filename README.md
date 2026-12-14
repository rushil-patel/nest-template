# Nest

A private, invite-only family space (the name is yours to change) for sharing photos and short videos of the baby. It's a mobile-first PWA: add it to your Home Screen and it opens and notifies like an app.

- **Parents** post photos and clips, set who can see each post, invite people and manage access.
- **Guests** see a chronological feed grouped by the baby's age, heart and comment, and get notifications.
- **Relationships**: everyone has a role (Grandma, Uncle, Friend…), a side of the family, an optional nickname ("Nani"), and a circle that decides what they can see: Family › Close circle › Friends.

Stack: Next.js 16 on Vercel · Supabase (Postgres, Row Level Security, email-code sign-in) · Cloudflare R2 (private media, signed URLs) · Web Push. About $0/month at family scale.

## How security works

- Sign-ups are off. Accounts exist only once someone claims a single-use invite link (stored as a SHA-256 hash, expires in 7 days, revocable).
- Sign-in is a 6-digit email code. Magic links would open Safari instead of the installed app.
- Every table has RLS (`supabase/migrations/0001_init.sql`). A guest's circle decides which posts, photos and comments they can read; only parents can write posts. A removed person sees nothing immediately, is banned from signing in, and their push subscriptions are deleted.
- Photos and videos live in a private R2 bucket. The server signs a read URL (valid 1–2 h) only for posts the person can see. Photos are re-encoded on the phone before upload, which strips GPS/EXIF.
- No indexing (`robots.txt`, `X-Robots-Tag`), strict CSP, no referrer.

## Set it up

Follow **[SETUP.md](SETUP.md)**. It's written for an AI coding agent to work through with you: what to
create, which settings to fill in (all listed in `.env.example`), and how to check each step. Plan on about
an hour.

Everything that makes a copy yours is a setting: the app's name and web address, your time zone, and your
own Supabase, Cloudflare R2, email and Vercel accounts. The baby's name and birthday are set inside the app.

## Costs and limits

| | Free tier | When you'd outgrow it |
|---|---|---|
| Vercel Hobby | plenty for a family | never, at this scale |
| Supabase | 500 MB database | years of comments; media isn't stored here |
| R2 | 10 GB | roughly 8,000 photos or 150 one-minute clips; then ~$0.015/GB/month |
| Gmail (or any SMTP) | a few hundred emails a day | sign-in codes and the Sunday email |

## Known limits

- iPhone HEVC videos may not play on some Android phones. On iPhone: Settings › Camera › Formats › Most Compatible. Server-side transcoding (Cloudflare Stream) can be added later.
- iOS sends notifications only when Nest is added to the Home Screen (iOS 16.4+). The app shows people how.

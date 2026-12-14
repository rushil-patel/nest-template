# Setting up your own copy

This guide is written for the AI coding agent (Claude Code or similar) helping a parent set up this app for
their own family. Work through it with them in order. It takes about an hour, most of it creating accounts.

**What they end up with:** a private, invite-only app at their own web address where they post photos and
short videos of their baby. Family and friends add it to their phone's Home Screen, get notifications, leave
stickers and comments, and can get a Sunday email of moments they missed (only after a parent sends it). It
runs on free tiers: about $0 a month for a family.

---

## Ground rules for the agent

- **The parent creates the accounts and handles the passwords.** Don't sign up for services, accept terms,
  or type passwords on their behalf. Tell them exactly what to click and what to copy back.
- **Secrets go in `.env.production.local`, never in chat and never in git.** Ask the parent to paste each
  value into that file themselves (it's git-ignored). Read it with `set -a; . ./.env.production.local;
  set +a` when a command needs it. Don't echo values back.
- **Ask before anything that reaches the outside world:** applying database changes to the live project,
  pushing settings to Vercel, deploying, and sending any email to a real person.
- **Check each step before moving on.** Every step below ends with a check.

---

## 0. What to ask the parent first

Collect these before starting. Write the non-secret ones into `.env.production.local` (copied from
`.env.example`) as you go.

| Ask | Goes into | Example |
|---|---|---|
| What should the app be called? It shows on Home Screens and in emails. Short is best. | `NEXT_PUBLIC_APP_NAME` | `Nest`, `Little Bean`, `Our Little One` |
| Which time zone does the family live in? | `APP_TIME_ZONE` | `America/Chicago`, `Europe/London` |
| Which email address should sign-in codes and the Sunday email come from? A Gmail address is easiest. | `SMTP_USER` | `ourbaby.app@gmail.com` |
| The email address of each parent (two at most is typical). | used in step 7 | |
| What should the web address be? It becomes `<name>.vercel.app`. | `NEXT_PUBLIC_APP_URL` | `https://little-bean.vercel.app` |

The **baby's name and birthday** are not settings. The parents enter them in the app after signing in
(You page), and can change them any time.

Tip: a dedicated Gmail account for the app (rather than a parent's personal one) keeps family email
separate, and it's what people will see as the sender.

Then copy the settings file:

```bash
cp .env.example .env.production.local
```

---

## 1. Tools on the computer

Needs Node 20.9 or newer and npm. Install the dependencies:

```bash
npm install
```

**Check:** `npx tsc --noEmit` finishes with no output.

---

## 2. Supabase: database and sign-in (free)

1. The parent creates an account at https://supabase.com and a **new project**. Pick the region closest to
   the family. Have them save the **database password** into `.env.production.local` as
   `SUPABASE_DB_PASSWORD`.
2. From **Project Settings › API keys**, have them paste into `.env.production.local`:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` / secret key → `SUPABASE_SERVICE_ROLE_KEY` (this one is powerful: server only)
3. Note the **project ref**, the `xxxx` in `https://xxxx.supabase.co`. You'll use it below.
4. The parent logs the CLI in (it opens a browser):
   ```bash
   npx supabase login
   ```
5. Link this folder and create all the tables, with the parent's OK:
   ```bash
   npx supabase link --project-ref <project ref>
   set -a; . ./.env.production.local; set +a
   npx supabase db push --remote --password "$SUPABASE_DB_PASSWORD"
   ```

**Check:** `npx supabase migration list --remote --password "$SUPABASE_DB_PASSWORD"` shows every file in
`supabase/migrations` as applied on the remote.

(Sign-in settings are pushed in step 6, once email and the web address are ready.)

---

## 3. Cloudflare R2: private photo storage (10 GB free)

Photos and videos live in a private bucket. Nothing is public; the app hands out short-lived links only to
people allowed to see each moment.

1. The parent creates a Cloudflare account and opens **R2**. Enabling R2 asks for a card, but the free tier
   covers a family.
2. Create a bucket, e.g. `<app>-media`. Keep it private: no public access, no custom domain. Put its name in
   `R2_BUCKET`.
3. **R2 › Manage API tokens › Create token:** permission **Object Read & Write**, applied to **that bucket
   only**. Paste the values into `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, and the account ID (shown on
   the R2 overview) into `R2_ACCOUNT_ID`.
4. Leave `R2_ENDPOINT` and `R2_REGION` empty (they're only for running the app locally).

CORS (which lets phones upload straight to the bucket) is set in step 6.

### Optional: nightly backup

The app can copy every photo, plus a snapshot of the database, into a second bucket every night. It's worth
it: it guards against a mistaken delete or a lost key.

1. Create a second bucket, e.g. `<app>-backup`, and an API token with Object Read & Write on **that bucket
   only**. Fill in `BACKUP_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`.
2. Recommended: in that bucket's settings, add **bucket lock** rules keeping objects under `m/`, `a/` and
   `db/` for 30 days. Then nothing in the backup can be deleted early, even with the key. (Dashboard:
   bucket › Settings › Bucket lock rules, or `npx wrangler r2 bucket lock --help`.)

Skip this and the app works the same; the You page just says backups aren't set up.

---

## 4. Email: sign-in codes and the Sunday email

People sign in with a 6-digit code sent by email (no passwords). Supabase sends the codes; the app sends the
Sunday email. Both use the same mailbox.

**With Gmail (simplest):**

1. On the Gmail account from step 0, turn on **2-Step Verification** (Google Account › Security).
2. Create an **App password** (Google Account › Security › App passwords). It's 16 letters.
3. Fill in: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<the address>`,
   `SMTP_PASS=<the app password>`.

Gmail allows a few hundred emails a day, which is plenty. Any other SMTP provider (Resend, Postmark,
Fastmail) works too: use its host, port 465 and credentials.

**Check** (logs in only, sends nothing):

```bash
set -a; . ./.env.production.local; set +a
node -e 'require("nodemailer").createTransport({host:process.env.SMTP_HOST,port:+process.env.SMTP_PORT,secure:process.env.SMTP_PORT==="465",auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}}).verify().then(()=>console.log("mail login OK"),e=>console.log("mail login failed:",e.code||e.message))'
```

---

## 5. The remaining settings

```bash
npx web-push generate-vapid-keys   # → NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY
openssl rand -hex 32               # → CRON_SECRET
```

Set `VAPID_SUBJECT=mailto:<the app's email address>`.

**Check:** every line in `.env.production.local` has a value, except the optional ones (`R2_ENDPOINT`,
`R2_REGION`, `MAIL_FROM`, and the three `BACKUP_` lines if backups were skipped).

---

## 6. Vercel: hosting (free Hobby plan)

1. The parent creates a Vercel account (https://vercel.com). Log the CLI in:
   ```bash
   npx vercel login
   ```
2. Create and link the project. The project name decides the address (`<name>.vercel.app`), so use the one
   from step 0:
   ```bash
   npx vercel link --yes --project <name>
   ```
   If that address is taken, pick another name and update `NEXT_PUBLIC_APP_URL` to match.
3. **Time zone of the scheduled jobs.** `vercel.json` runs four daily jobs, with times in **UTC**. Adjust
   the hours so they land at sensible local times for the family:

   | Job | What it does | Set it to about | Default (UTC) |
   |---|---|---|---|
   | `/api/cron/keepalive` | keeps the free database from pausing | any time | `0 9 * * *` |
   | `/api/cron/backup` | nightly backup (if set up) | the middle of the night | `0 10 * * *` |
   | `/api/cron/portrait` | "time for this month's portrait" and letter reminders to parents | 9am local | `0 17 * * *` |
   | `/api/cron/digest` | prepares the Sunday email and notifies the parents | Sunday 8am local | `0 16 * * 0` |

   UTC hour = local hour − UTC offset. For New York (UTC−5): 9am → `0 14 * * *`, Sunday 8am →
   `0 13 * * 0`. Also set `regions` in `vercel.json` to the Vercel region closest to the Supabase project
   (e.g. `iad1` for US East, `lhr1` for London, `sfo1` for US West).
4. Add every setting to Vercel's production environment, **with the parent's OK**. Leave out
   `SUPABASE_DB_PASSWORD`, `R2_ENDPOINT` and `R2_REGION`. Don't print values while doing it:
   ```bash
   set -a; . ./.env.production.local; set +a
   for k in NEXT_PUBLIC_APP_NAME NEXT_PUBLIC_APP_URL APP_TIME_ZONE NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET NEXT_PUBLIC_VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY VAPID_SUBJECT SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS CRON_SECRET BACKUP_BUCKET BACKUP_R2_ACCESS_KEY_ID BACKUP_R2_SECRET_ACCESS_KEY MAIL_FROM; do
     v="${!k}"; [ -n "$v" ] && printf '%s' "$v" | npx vercel env add "$k" production >/dev/null && echo "$k added"
   done
   ```
   (`${!k}` needs bash. In zsh, run the loop with `bash -c '…'` or use `${(P)k}`.)
5. Fill the deploy templates with these settings, then apply them, **with the parent's OK**:
   ```bash
   node --env-file=.env.production.local scripts/prepare-deploy.mjs
   npx wrangler login                                     # parent signs in to Cloudflare
   npx wrangler r2 bucket cors set "$R2_BUCKET" --file deploy/out/r2-cors.json
   npx supabase config push --workdir deploy/out --remote=<project ref> --yes
   ```
   The Supabase push turns **off** public sign-up (accounts only come from invites), turns on 6-digit email
   codes, sets the sign-in email template and name, and points Supabase at the mailbox from step 4.
6. Deploy:
   ```bash
   npx vercel deploy --prod --yes
   ```

**Check:**
- `curl -s -o /dev/null -w "%{http_code}\n" $NEXT_PUBLIC_APP_URL/login` → `200`
- `curl -s -o /dev/null -w "%{http_code}\n" $NEXT_PUBLIC_APP_URL/api/cron/keepalive` → `401` (jobs refuse
  calls without the secret)
- `curl -s -H "authorization: Bearer $CRON_SECRET" $NEXT_PUBLIC_APP_URL/api/cron/keepalive` → `{"ok":true…}`

---

## 7. Add the parents and sign in

Create a parent account for each parent (run once per person; `Mom`, `Dad` or `Parent` is how the app labels
them):

```bash
node --env-file=.env.production.local scripts/add-parent.mjs parent1@example.com "Full Name" Mom
node --env-file=.env.production.local scripts/add-parent.mjs parent2@example.com "Full Name" Dad
```

Then the parent:

1. Opens the app address on their phone and signs in with their email. A 6-digit code arrives within a
   minute. If it doesn't, check the spam folder, then step 4.
2. Adds it to the Home Screen (the app shows how), opens it from there, and turns on notifications on the
   **You** page. On iPhone, notifications only work from the Home Screen.
3. On **You**, sets the baby's name and birthday.
4. Posts a first moment.
5. On **People**, invites family and friends. Each invite is a single-use link sent however they like
   (text, WhatsApp). Each person gets a circle (Family, Close, Friends) that decides what they can see, and
   moments can be shared with just one circle.

**Check:** a test invite to the parent's own second email address can be claimed, and that guest sees the
moment.

---

## 8. Make it theirs (optional)

- **Icons:** the app ships with a simple nest-and-egg icon in morning, day and night colours (the Home
  Screen icon changes through the day). To use their own art, replace the PNGs in `public/icons/app/`,
  keeping the same names and sizes (`morning-192.png` etc.; the `-maskable` ones need about 20% padding).
  `node scripts/make-icons.mjs` redraws the defaults.
- **Name:** change `NEXT_PUBLIC_APP_NAME` in Vercel, rerun step 6.5 (so emails match), and redeploy.

---

## How it fits together (for the agent)

- **Next.js** app (App Router, server actions) on Vercel. Read `AGENTS.md` before changing code.
- **Supabase** for Postgres, Row Level Security and email-code sign-in. The schema is
  `supabase/migrations/*.sql`, applied in order with `supabase db push`. Every table has RLS: a guest's
  circle decides what they can read, and parents alone can post, invite and remove people.
- **R2** for photos and videos. The server signs short-lived read links only for moments a person may see.
- **Settings** that make a copy someone's own live in `lib/brand.ts` (app name, time zone) and
  `.env.example`. Nothing about a particular family is in the code.
- **Scheduled jobs** are in `vercel.json` and `app/api/cron/*`. Each checks `CRON_SECRET`.
- **The Sunday email** never sends on its own: the Sunday job prepares a draft and notifies the parents, and
  a parent sends or skips it from the "This week's email" page.

## Running it on the computer (for development)

Needs Docker.

```bash
npx supabase start                # local database, sign-in and storage; emails appear at http://127.0.0.1:54324
cp .env.example .env.local        # fill with the keys `supabase start` prints, NEXT_PUBLIC_APP_URL=http://localhost:3000,
                                  # R2_ENDPOINT=http://127.0.0.1:54321/storage/v1/s3, R2_REGION=local, and leave SMTP_HOST empty
npm run dev
```

Create the local bucket once (`POST /storage/v1/bucket {"id":"<R2_BUCKET>","public":false}` with the service
key), and add a local parent with `node --env-file=.env.local scripts/add-parent.mjs …`. Without
`SMTP_HOST`, the Sunday email is saved to your system's temp folder (`nest-dev-mail`) instead of being sent.

Access-rule tests (they roll back after running):

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/rls.sql
```

## Known limits

- iPhone HEVC videos may not play on some Android phones. On iPhone: Settings › Camera › Formats › Most
  Compatible.
- iOS shows notifications only when the app is added to the Home Screen (iOS 16.4 or later).
- The free Supabase plan pauses after a week without activity; the keepalive job prevents that.

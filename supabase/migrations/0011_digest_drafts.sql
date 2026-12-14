-- The Sunday email goes out only when a parent says so. Sunday's job prepares the week's draft; a parent
-- reviews it in the app and sends it (or skips the week). Writes happen on the server after checking the
-- person is a parent; the parents can read the drafts.

create table public.digest_drafts (
  week_of      date primary key,
  since        timestamptz not null,           -- the week's moments start here
  prepared_at  timestamptz not null default now(),
  sent_at      timestamptz,
  sent_by      uuid references public.profiles (id) on delete set null,
  sent_count   int not null default 0,
  failed_count int not null default 0,
  skipped_at   timestamptz,
  skipped_by   uuid references public.profiles (id) on delete set null,
  check (sent_at is null or skipped_at is null)
);

alter table public.digest_drafts enable row level security;
create policy digest_drafts_read on public.digest_drafts for select using (public.is_parent());
revoke all on public.digest_drafts from anon;
revoke insert, update, delete, truncate, trigger, references on public.digest_drafts from authenticated;

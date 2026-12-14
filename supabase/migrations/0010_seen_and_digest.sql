-- "Seen by": who has looked at each moment, for the parents only. And the Sunday email: who wants it, and a
-- log so nobody gets the same week twice.

create table public.post_views (
  post_id  uuid not null references public.posts (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  seen_at  timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_views_user_idx on public.post_views (user_id, seen_at desc);

alter table public.post_views enable row level security;
-- Parents see everyone's; each person sees only their own (used to skip moments they've already seen).
create policy post_views_read on public.post_views for select using (public.is_parent() or user_id = auth.uid());
-- You can only record yourself, on a published moment you're allowed to see. No updates or deletes.
create policy post_views_add on public.post_views for insert with check (user_id = auth.uid() and public.can_engage(post_id));

revoke all on public.post_views from anon;
revoke update, delete, truncate, trigger, references on public.post_views from authenticated;

-- The Sunday email is on unless someone turns it off (their own setting; protect_profile doesn't block it).
alter table public.profiles add column weekly_email boolean not null default true;

create table public.digest_log (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  week_of   date not null,
  sent_at   timestamptz not null default now(),
  posts     uuid[] not null,
  primary key (user_id, week_of)
);
alter table public.digest_log enable row level security;
revoke all on public.digest_log from anon, authenticated;

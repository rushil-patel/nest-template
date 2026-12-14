-- Nest: private family space. Every table has RLS on; the service role (server only) bypasses it.

create extension if not exists pgcrypto;

create type public.circle as enum ('family', 'close', 'friends');

-- ── Settings (single row) ────────────────────────────────────────────────
create table public.app_settings (
  id          int primary key default 1 check (id = 1),
  baby_name   text not null default 'Baby',
  birth_date  date,
  cover_key   text,
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

-- ── People ───────────────────────────────────────────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 60),
  nickname      text check (char_length(nickname) <= 40),
  avatar_key    text,
  role          text not null default 'member' check (role in ('parent', 'member')),
  circle        public.circle not null default 'friends',
  relationship  text check (char_length(relationship) <= 40),   -- "Grandma", "Uncle", "Friend"…
  side_of       uuid references public.profiles (id) on delete set null, -- whose side of the family
  created_at    timestamptz not null default now(),
  removed_at    timestamptz
);

create table public.invites (
  id            uuid primary key default gen_random_uuid(),
  token_hash    text not null unique,
  email         text,
  display_name  text,
  nickname      text,
  circle        public.circle not null default 'friends',
  relationship  text,
  side_of       uuid references public.profiles (id) on delete set null,
  created_by    uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  claimed_by    uuid references public.profiles (id) on delete set null,
  claimed_at    timestamptz,
  revoked_at    timestamptz
);

-- ── Posts ────────────────────────────────────────────────────────────────
create table public.posts (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles (id) on delete cascade,
  caption     text check (char_length(caption) <= 2000),
  milestone   text check (char_length(milestone) <= 60),
  taken_at    timestamptz not null default now(),
  audience    int not null default 1 check (audience between 1 and 3), -- 1 everyone, 2 close+family, 3 family
  created_at  timestamptz not null default now()
);
create index posts_taken_at_idx on public.posts (taken_at desc, id desc);

create table public.post_media (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  kind        text not null check (kind in ('photo', 'video')),
  key_full    text not null,
  key_thumb   text not null,          -- photo thumb, or video poster frame
  width       int not null,
  height      int not null,
  duration_s  real,
  thumbhash   text,
  position    int not null default 0
);
create index post_media_post_idx on public.post_media (post_id, position);

create table public.reactions (
  post_id     uuid not null references public.posts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  emoji       text not null default '❤️' check (char_length(emoji) <= 8),
  created_at  timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);

create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index comments_post_idx on public.comments (post_id, created_at);

-- ── Notifications ────────────────────────────────────────────────────────
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (type in ('post', 'comment', 'reaction')),
  post_id     uuid references public.posts (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete cascade,
  preview     text,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.push_subs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

-- ── Helpers ──────────────────────────────────────────────────────────────
create function public.circle_rank(c public.circle) returns int
language sql immutable as $$
  select case c when 'family' then 3 when 'close' then 2 else 1 end
$$;

-- Rank of the signed-in person: 99 for parents, 1–3 for guests, 0 for removed / unknown.
create function public.my_rank() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when p.role = 'parent' then 99 else public.circle_rank(p.circle) end
    from public.profiles p
    where p.id = auth.uid() and p.removed_at is null
  ), 0)
$$;

create function public.is_parent() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_rank() = 99
$$;

create function public.can_see_post(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where id = pid and audience <= public.my_rank())
$$;

-- Guests can change their own name, nickname and avatar, but never their access.
create function public.protect_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_parent() or auth.uid() is null then return new; end if;
  if new.role is distinct from old.role
     or new.circle is distinct from old.circle
     or new.relationship is distinct from old.relationship
     or new.side_of is distinct from old.side_of
     or new.removed_at is distinct from old.removed_at then
    raise exception 'Only parents can change access';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

-- ── Row Level Security ───────────────────────────────────────────────────
alter table public.app_settings  enable row level security;
alter table public.profiles      enable row level security;
alter table public.invites       enable row level security;
alter table public.posts         enable row level security;
alter table public.post_media    enable row level security;
alter table public.reactions     enable row level security;
alter table public.comments      enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subs     enable row level security;

create policy settings_read   on public.app_settings for select using (public.my_rank() > 0);
create policy settings_write  on public.app_settings for update using (public.is_parent());

create policy profiles_read   on public.profiles for select using (public.my_rank() > 0);
create policy profiles_update on public.profiles for update
  using (id = auth.uid() or public.is_parent()) with check (id = auth.uid() or public.is_parent());

create policy invites_parent  on public.invites for all using (public.is_parent()) with check (public.is_parent());

create policy posts_read      on public.posts for select using (audience <= public.my_rank());
create policy posts_insert    on public.posts for insert with check (public.is_parent() and author_id = auth.uid());
create policy posts_update    on public.posts for update using (public.is_parent());
create policy posts_delete    on public.posts for delete using (public.is_parent());

create policy media_read      on public.post_media for select using (public.can_see_post(post_id));
create policy media_write     on public.post_media for all using (public.is_parent()) with check (public.is_parent());

create policy reactions_read  on public.reactions for select using (public.can_see_post(post_id));
create policy reactions_add   on public.reactions for insert with check (user_id = auth.uid() and public.can_see_post(post_id));
create policy reactions_del   on public.reactions for delete using (user_id = auth.uid());

create policy comments_read   on public.comments for select using (public.can_see_post(post_id));
create policy comments_add    on public.comments for insert with check (user_id = auth.uid() and public.can_see_post(post_id));
create policy comments_edit   on public.comments for update using (user_id = auth.uid() or public.is_parent());

create policy notif_read      on public.notifications for select using (user_id = auth.uid());
create policy notif_update    on public.notifications for update using (user_id = auth.uid());

create policy push_own        on public.push_subs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

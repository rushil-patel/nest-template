-- Invited people can share photos too, when a parent allows it. Their posts wait for a parent's review.

-- ── Who may share ────────────────────────────────────────────────────────
alter table public.profiles add column if not exists can_share boolean not null default false;
alter table public.invites  add column if not exists can_share boolean not null default false;

-- Guests can't give themselves sharing (or any other access).
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_parent() or auth.uid() is null then return new; end if;
  if new.role is distinct from old.role
     or new.circle is distinct from old.circle
     or new.relationship is distinct from old.relationship
     or new.side_of is distinct from old.side_of
     or new.removed_at is distinct from old.removed_at
     or new.can_share is distinct from old.can_share then
    raise exception 'Only parents can change access';
  end if;
  return new;
end $$;

-- ── Waiting for review ───────────────────────────────────────────────────
alter table public.posts add column if not exists status text not null default 'published' check (status in ('pending', 'published'));
alter table public.posts add column if not exists reviewed_by uuid references public.profiles (id) on delete set null;
alter table public.posts add column if not exists reviewed_at timestamptz;
create index if not exists posts_pending_idx on public.posts (status, created_at) where status = 'pending';

create function public.i_can_share() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.removed_at is null and (p.role = 'parent' or p.can_share))
$$;

-- Seeing a post: published to your circle, or your own, or you're a parent (who review waiting posts).
create or replace function public.can_see_post(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts
    where id = pid and public.my_rank() > 0
      and ((status = 'published' and audience <= public.my_rank()) or author_id = auth.uid() or public.is_parent())
  )
$$;

-- Hearts and comments only on published posts you can see.
create function public.can_engage(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where id = pid and status = 'published' and audience <= public.my_rank())
$$;

drop policy posts_read on public.posts;
create policy posts_read on public.posts for select using (public.can_see_post(id));

drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert with check (author_id = auth.uid() and public.i_can_share());

drop policy posts_delete on public.posts;
create policy posts_delete on public.posts for delete using (public.is_parent() or (author_id = auth.uid() and public.my_rank() > 0));

-- A guest's post always starts as waiting, for everyone, with no milestone, whatever the app sends.
create function public.guard_guest_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_parent() then
    new.status := 'pending';
    new.audience := 1;
    new.milestone := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;
create trigger posts_guard_guest before insert on public.posts
  for each row execute function public.guard_guest_post();

-- Photos: parents as before; a guest only adds to their own waiting post, and at most 60 a day.
drop policy media_write on public.post_media;
create policy media_parent on public.post_media for all using (public.is_parent()) with check (public.is_parent());
create policy media_guest_add on public.post_media for insert with check (
  exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid() and p.status = 'pending')
  and public.i_can_share()
);

create function public.guard_guest_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null or public.is_parent() then return new; end if;
  if new.key_full !~ ('^m/' || new.post_id::text || '/[A-Za-z0-9_-]+\.(webp|jpg|mp4|mov)$')
     or new.key_thumb !~ ('^m/' || new.post_id::text || '/[A-Za-z0-9_-]+\.(webp|jpg)$') then
    raise exception 'Photos must be uploaded to this post';
  end if;
  select count(*) into n from public.post_media m join public.posts p on p.id = m.post_id
    where p.author_id = auth.uid() and p.created_at > now() - interval '1 day';
  if n >= 60 then raise exception 'Daily sharing limit reached'; end if;
  return new;
end $$;
create trigger post_media_guard_guest before insert on public.post_media
  for each row execute function public.guard_guest_media();

drop policy reactions_add on public.reactions;
create policy reactions_add on public.reactions for insert with check (user_id = auth.uid() and public.can_engage(post_id));
drop policy comments_add on public.comments;
create policy comments_add on public.comments for insert with check (user_id = auth.uid() and public.can_engage(post_id));

-- ── Notifications for review ─────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in ('post', 'comment', 'reaction', 'review', 'approved', 'declined'));

revoke execute on function public.i_can_share(), public.can_engage(uuid) from public, anon;
grant execute on function public.i_can_share(), public.can_engage(uuid) to authenticated, service_role;
revoke execute on function public.guard_guest_post(), public.guard_guest_media() from public, anon, authenticated;

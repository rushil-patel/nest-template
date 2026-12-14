-- Security hardening after the December 2026 audit.

-- 1. Signed-out visitors (anon) get no table or function access at all. Row rules already returned nothing;
--    this removes the permissions underneath, including ones the web API never offers (truncate, triggers).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;

revoke execute on function public.my_rank(), public.is_parent(), public.can_see_post(uuid), public.circle_rank(public.circle) from public, anon;
grant execute on function public.my_rank(), public.is_parent(), public.can_see_post(uuid), public.circle_rank(public.circle) to authenticated, service_role;

-- 2. A profile photo can only point at that person's own uploads (a/<their id>/…). Before this, a guest could
--    point theirs at a family photo; setting a new profile photo then deleted the "old" one from storage.
create function public.guard_avatar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
     and new.avatar_key is distinct from old.avatar_key
     and new.avatar_key is not null
     and new.avatar_key not like 'a/' || new.id::text || '/%' then
    raise exception 'Profile photos must be your own upload';
  end if;
  return new;
end $$;
create trigger profiles_guard_avatar before update on public.profiles
  for each row execute function public.guard_avatar();

-- 3. Comments: only the text and deletion can change; never which post, whose, or when.
create function public.guard_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (new.post_id is distinct from old.post_id or new.user_id is distinct from old.user_id or new.created_at is distinct from old.created_at) then
    raise exception 'Comments can only be edited or deleted';
  end if;
  return new;
end $$;
create trigger comments_guard before update on public.comments
  for each row execute function public.guard_comment();

-- 4. Notifications: people can only mark their own as read.
create function public.guard_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (row(new.id, new.user_id, new.type, new.post_id, new.actor_id, new.preview, new.created_at)
      is distinct from row(old.id, old.user_id, old.type, old.post_id, old.actor_id, old.preview, old.created_at)) then
    raise exception 'Only read status can change';
  end if;
  return new;
end $$;
create trigger notifications_guard before update on public.notifications
  for each row execute function public.guard_notification();

revoke execute on function public.guard_avatar(), public.guard_comment(), public.guard_notification() from public, anon, authenticated;

-- The monthly portrait: one photo per month of age (0 = the day they were born), chosen by the parents.
-- Together they make the flipbook. A portrait is a pointer to a photo already in Nest, so whoever can't
-- see that photo can't see the portrait either (post_media's own rules decide).

create table public.portraits (
  month     smallint primary key check (month between 0 and 240),
  media_id  uuid not null references public.post_media (id) on delete cascade,
  set_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  set_at    timestamptz not null default now()
);
create index portraits_media_idx on public.portraits (media_id);

alter table public.portraits enable row level security;
create policy portraits_read on public.portraits for select using (public.my_rank() > 0);
create policy portraits_add on public.portraits for insert with check (public.is_parent() and set_by = auth.uid());
create policy portraits_change on public.portraits for update using (public.is_parent()) with check (public.is_parent() and set_by = auth.uid());
create policy portraits_remove on public.portraits for delete using (public.is_parent());

-- Only photos (not clips) from published moments can be portraits.
create function public.guard_portrait() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.post_media m join public.posts p on p.id = m.post_id
    where m.id = new.media_id and m.kind = 'photo' and p.status = 'published'
  ) then
    raise exception 'Pick a photo from a moment in Nest';
  end if;
  new.set_at := now();
  return new;
end $$;
create trigger portraits_guard before insert or update on public.portraits
  for each row execute function public.guard_portrait();

revoke all on public.portraits from anon;
revoke truncate, trigger, references on public.portraits from authenticated;
revoke execute on function public.guard_portrait() from public, anon, authenticated;

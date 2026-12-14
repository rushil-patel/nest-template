-- Letters to the baby: written or spoken now, sealed until a day the writer picks.
-- What a letter says is only ever readable by the person who wrote it and the parents. Everyone else in
-- Nest sees just the envelope: who it's from and when it opens (letter_envelopes below).

create table public.letters (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text check (char_length(body) <= 20000),
  -- Voice notes live with the photos (under m/, so the nightly backup and its lock cover them).
  audio_key   text check (audio_key ~ '^m/letters/[0-9a-f-]{36}/[A-Za-z0-9_-]{8,40}\.(m4a|mp4|webm|ogg)$'),
  audio_type  text check (audio_type in ('audio/mp4', 'audio/webm', 'audio/ogg', 'audio/aac', 'audio/mpeg')),
  audio_seconds int check (audio_seconds between 1 and 900),
  occasion    text not null check (char_length(btrim(occasion)) between 1 and 60),
  open_on     date,           -- null: the parents unseal it when the time comes (a wedding, "when he's ready")
  opened_at   timestamptz,    -- when a parent unsealed an undated letter
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (coalesce(btrim(body), '') <> '' or audio_key is not null),
  check ((audio_key is null) = (audio_type is null)),
  check (audio_key is null or audio_key like 'm/letters/' || author_id::text || '/%'),
  check (open_on is null or open_on > created_at::date),
  check (opened_at is null or open_on is null)
);
create index letters_author_idx on public.letters (author_id);

alter table public.letters enable row level security;
create policy letters_read on public.letters for select using (author_id = auth.uid() or public.is_parent());
create policy letters_add on public.letters for insert with check (author_id = auth.uid() and public.my_rank() > 0);
create policy letters_edit on public.letters for update using (author_id = auth.uid() or public.is_parent()) with check (author_id = auth.uid() or public.is_parent());
create policy letters_remove on public.letters for delete using (author_id = auth.uid() or public.is_parent());

create function public.guard_letter() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    if new.opened_at is not null then raise exception 'A new letter starts sealed'; end if;
    select count(*) into n from public.letters where author_id = new.author_id and created_at > now() - interval '1 day';
    if n >= 20 then raise exception 'That''s a lot of letters for one day. Try again tomorrow.'; end if;
    return new;
  end if;
  if new.author_id is distinct from old.author_id or new.created_at is distinct from old.created_at then
    raise exception 'Letters keep their writer';
  end if;
  if (new.body, new.audio_key, new.audio_type, new.audio_seconds, new.occasion, new.open_on)
     is distinct from (old.body, old.audio_key, old.audio_type, old.audio_seconds, old.occasion, old.open_on) then
    -- Only the writer changes what a letter says, and only while it's still sealed.
    if old.author_id <> auth.uid() then raise exception 'Only the writer can change a letter'; end if;
    if old.opened_at is not null or (old.open_on is not null and old.open_on <= current_date) then
      raise exception 'This letter has been opened';
    end if;
    if new.open_on is not null and new.open_on <= current_date then raise exception 'Pick a day still to come'; end if;
  end if;
  if new.opened_at is distinct from old.opened_at then
    -- Only the parents unseal, and only letters that were waiting for them (no date).
    if not public.is_parent() then raise exception 'Only parents unseal letters'; end if;
    if old.open_on is not null or old.opened_at is not null or new.opened_at is null then raise exception 'This letter opens on its own day'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger letters_guard before insert or update on public.letters
  for each row execute function public.guard_letter();

-- The envelopes everyone in Nest can see: who wrote one and when it opens. Never what it says.
create function public.letter_envelopes()
returns table (id uuid, author_id uuid, occasion text, open_on date, opened_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.author_id, l.occasion, l.open_on, l.opened_at, l.created_at
  from public.letters l
  where public.my_rank() > 0
  order by l.created_at;
$$;

revoke all on public.letters from anon;
revoke truncate, trigger, references on public.letters from authenticated;
revoke execute on function public.guard_letter() from public, anon, authenticated;
revoke execute on function public.letter_envelopes() from public, anon;
grant execute on function public.letter_envelopes() to authenticated;

-- Parents hear when someone seals a letter.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in ('post', 'comment', 'reaction', 'review', 'approved', 'declined', 'letter'));

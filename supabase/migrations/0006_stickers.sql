-- Sticker reactions: a built-in set plus a shared family sticker book that anyone can add to.
-- Custom stickers are stored as drawing data (a 16x16 pixel grid, or a few words on a shape), never as
-- uploaded images or SVG, so nothing anyone makes can carry script or tracking.

create table public.stickers (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('pixel', 'words')),
  -- 256 cells, row by row: 0 is empty, 1-c are the twelve palette colours.
  -- (Postgres regexes can't repeat more than 255 times, so the length is checked on its own.)
  px          text check (char_length(px) = 256 and px !~ '[^0-9a-c]' and px ~ '[1-9a-c]'),
  words       text check (char_length(btrim(words)) between 1 and 18),
  tone        text check (tone in ('coral', 'sunny', 'sprout', 'sky', 'bubblegum', 'ink')),
  shape       text check (shape in ('round', 'pill', 'burst')),
  created_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,
  check (
    (kind = 'pixel' and px is not null and words is null and tone is null and shape is null)
    or (kind = 'words' and px is null and words is not null and tone is not null and shape is not null)
  )
);
create index stickers_live_idx on public.stickers (created_at) where removed_at is null;

alter table public.stickers enable row level security;
create policy stickers_read on public.stickers for select using (public.my_rank() > 0);
create policy stickers_add on public.stickers for insert with check (created_by = auth.uid() and public.my_rank() > 0);
-- Taking a sticker out of the book (the maker, or a parent). Rows stay so stickers already on posts still show.
create policy stickers_remove on public.stickers for update using (created_by = auth.uid() or public.is_parent()) with check (created_by = auth.uid() or public.is_parent());

create function public.guard_sticker() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      select count(*) into n from public.stickers where created_by = auth.uid() and created_at > now() - interval '1 day';
      if n >= 20 then raise exception 'That''s a lot of stickers for one day. Try again tomorrow.'; end if;
    end if;
    return new;
  end if;
  -- Updates may only take a sticker out of the book (or put it back).
  if (new.kind, new.px, new.words, new.tone, new.shape, new.created_by, new.created_at)
     is distinct from (old.kind, old.px, old.words, old.tone, old.shape, old.created_by, old.created_at) then
    raise exception 'Stickers can only be removed';
  end if;
  return new;
end $$;
create trigger stickers_guard before insert or update on public.stickers
  for each row execute function public.guard_sticker();

-- Reactions name a sticker: a built-in key, or a custom sticker's id.
alter table public.reactions drop constraint if exists reactions_emoji_check;
alter table public.reactions rename column emoji to sticker;
alter table public.reactions alter column sticker set default 'heart';
update public.reactions set sticker = 'heart' where sticker = '❤️';
alter table public.reactions add constraint reactions_sticker_check check (
  sticker in ('heart', 'duck', 'star', 'sun', 'flower', 'rainbow', 'aww', 'cutie', 'love', 'wow')
  or sticker ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
);

-- At most three stickers per person per post, and only stickers still in the book.
create function public.guard_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.sticker ~ '^[0-9a-f]{8}-' and not exists (select 1 from public.stickers s where s.id = new.sticker::uuid and s.removed_at is null) then
    raise exception 'That sticker isn''t in the book any more';
  end if;
  select count(*) into n from public.reactions where post_id = new.post_id and user_id = new.user_id;
  if n >= 3 then raise exception 'Three stickers each per moment'; end if;
  return new;
end $$;
create trigger reactions_guard before insert on public.reactions
  for each row execute function public.guard_reaction();

revoke all on public.stickers from anon;
revoke truncate, trigger, references, delete on public.stickers from authenticated;
revoke execute on function public.guard_sticker(), public.guard_reaction() from public, anon, authenticated;

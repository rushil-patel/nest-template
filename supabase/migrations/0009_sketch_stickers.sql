-- Freehand stickers: smoothed strokes stored as numbers only (colour, width, fill, then points on a 0-200
-- canvas), never as SVG. lib/sketch.ts writes and reads the format; the app draws the curves itself.

alter table public.stickers add column strokes text check (
  char_length(strokes) <= 8000
  and strokes ~ '^[1-9a-c][1-9][01]( [0-9]{1,3})+(;[1-9a-c][1-9][01]( [0-9]{1,3})+)*$'
);

alter table public.stickers drop constraint stickers_kind_check;
alter table public.stickers add constraint stickers_kind_check check (kind in ('pixel', 'words', 'sketch'));

alter table public.stickers drop constraint stickers_check;
alter table public.stickers add constraint stickers_check check (
  (kind = 'pixel' and px is not null and words is null and tone is null and shape is null and strokes is null)
  or (kind = 'words' and px is null and words is not null and tone is not null and shape is not null and strokes is null)
  or (kind = 'sketch' and px is null and words is null and tone is null and shape is null and strokes is not null)
);

-- Updates may still only take a sticker out of the book (or put it back): strokes can't change either.
create or replace function public.guard_sticker() returns trigger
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
  if (new.kind, new.px, new.words, new.tone, new.shape, new.strokes, new.created_by, new.created_at)
     is distinct from (old.kind, old.px, old.words, old.tone, old.shape, old.strokes, old.created_by, old.created_at) then
    raise exception 'Stickers can only be removed';
  end if;
  return new;
end $$;
revoke execute on function public.guard_sticker() from public, anon, authenticated;

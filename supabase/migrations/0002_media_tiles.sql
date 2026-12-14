-- A small image per photo or clip for the gallery grid (short side 384px), made on the server after upload.
alter table public.post_media add column if not exists key_tile text;

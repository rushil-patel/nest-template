-- Access-rule tests. Run: psql "$DB_URL" -f supabase/tests/rls.sql   (everything rolls back)
begin;

-- Fixtures
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'p@t.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'fam@t.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'friend@t.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'gone@t.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'nobody@t.test');
insert into public.profiles (id, display_name, role, circle, removed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'Parent', 'parent', 'family', null),
  ('00000000-0000-0000-0000-0000000000a2', 'Family', 'member', 'family', null),
  ('00000000-0000-0000-0000-0000000000a3', 'Friend', 'member', 'friends', null),
  ('00000000-0000-0000-0000-0000000000a4', 'Removed', 'member', 'family', now());
insert into public.posts (id, author_id, caption, audience) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'everyone', 1),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 'family only', 3);
insert into public.post_media (post_id, kind, key_full, key_thumb, width, height) values
  ('00000000-0000-0000-0000-0000000000b3', 'photo', 'm/x/f', 'm/x/t', 10, 10);

create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.expect(label text, got bigint, want bigint) returns void language plpgsql as $$
begin
  if got <> want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

-- Parent sees everything
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect('parent sees both posts', (select count(*) from posts), 2);
reset role;

-- Family member sees both, including the family-only media
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect('family sees both posts', (select count(*) from posts), 2);
select pg_temp.expect('family sees family-only media', (select count(*) from post_media), 1);
select pg_temp.expect('family cannot read invites', (select count(*) from invites), 0);
reset role;

-- Friend sees only the everyone post, and none of its family-only media
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect('friend sees one post', (select count(*) from posts), 1);
select pg_temp.expect('friend sees no family-only media', (select count(*) from post_media), 0);
reset role;

-- Removed person and person without a profile see nothing
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a4');
select pg_temp.expect('removed sees nothing', (select count(*) from posts) + (select count(*) from profiles), 0);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a5');
select pg_temp.expect('no-profile sees nothing', (select count(*) from posts) + (select count(*) from app_settings), 0);
reset role;

-- Guests can't post, can't comment on hidden posts, can't promote themselves
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
do $$ begin
  begin
    insert into posts (author_id, caption) values ('00000000-0000-0000-0000-0000000000a3', 'sneaky');
    raise exception 'FAIL guest inserted a post';
  exception when insufficient_privilege then raise notice 'ok  guest cannot post';
  end;
  begin
    insert into comments (post_id, user_id, body) values ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a3', 'hi');
    raise exception 'FAIL friend commented on a family-only post';
  exception when insufficient_privilege then raise notice 'ok  friend cannot comment on hidden post';
  end;
  begin
    update profiles set circle = 'family' where id = '00000000-0000-0000-0000-0000000000a3';
    raise exception 'FAIL guest changed their own circle';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'ok  guest cannot change their own access';
  end;
end $$;
insert into comments (post_id, user_id, body) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a3', 'so cute');
select pg_temp.expect('friend can comment on everyone post', (select count(*) from comments), 1);
reset role;

rollback;

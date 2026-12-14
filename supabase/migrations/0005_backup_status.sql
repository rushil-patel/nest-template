-- When the nightly backup last ran, so the parents can see it's working. Written only by the server.
create table public.backup_status (
  id int primary key default 1 check (id = 1),
  ran_at timestamptz,
  ok boolean not null default false,
  photos int not null default 0,
  copied int not null default 0,
  remaining int not null default 0,
  note text
);
insert into public.backup_status (id) values (1);
alter table public.backup_status enable row level security;
create policy backup_status_read on public.backup_status for select using (public.is_parent());
revoke all on public.backup_status from anon;
revoke insert, update, delete, truncate, trigger, references on public.backup_status from authenticated;

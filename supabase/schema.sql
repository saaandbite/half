-- Everything HALF needs, kept apart so it can share a Supabase project with another app.
-- Rooms hold both cards and the answer key. The "half" schema is not exposed by the API;
-- the only way in is the three functions below, and each asks for HALF's own token.
-- The server therefore never needs the project's secret key.
create schema half;
revoke all on schema half from public;

create table half.rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  version integer not null default 1,
  data jsonb not null check (pg_column_size(data) < 200000),
  created_at timestamptz not null default now()
);
create index rooms_created_at on half.rooms (created_at);
alter table half.rooms enable row level security;

-- One row: the SHA-256 of the token. Set it with:
--   insert into half.access (token_hash) values ('<sha256 of HALF_DB_TOKEN, in hex>');
create table half.access (only_row boolean primary key default true check (only_row), token_hash text not null);
alter table half.access enable row level security;

create function half.check_token(token text) returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from half.access where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')) then
    raise exception 'wrong token' using errcode = '42501';
  end if;
end $$;

create function public.half_room_get(token text, room_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform half.check_token(token);
  return (select jsonb_build_object('room', data, 'version', version) from half.rooms where code = room_code);
end $$;

-- False if the code is taken. Also clears rooms older than a day.
create function public.half_room_insert(token text, room_code text, room jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform half.check_token(token);
  delete from half.rooms where created_at < now() - interval '24 hours';
  insert into half.rooms (code, data) values (room_code, room) on conflict (code) do nothing;
  return found;
end $$;

-- False if someone else saved since this version was read.
create function public.half_room_update(token text, room_code text, room jsonb, read_version integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform half.check_token(token);
  update half.rooms set data = room, version = version + 1 where code = room_code and version = read_version;
  return found;
end $$;

revoke execute on function half.check_token(text), public.half_room_get(text, text), public.half_room_insert(text, text, jsonb), public.half_room_update(text, text, jsonb, integer) from public;
revoke execute on function public.half_room_get(text, text), public.half_room_insert(text, text, jsonb), public.half_room_update(text, text, jsonb, integer) from authenticated;
grant execute on function public.half_room_get(text, text), public.half_room_insert(text, text, jsonb), public.half_room_update(text, text, jsonb, integer) to anon;

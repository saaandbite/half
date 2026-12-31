-- Run once in the Supabase SQL editor.
create table if not exists public.rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  version integer not null default 1,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists rooms_created_at on public.rooms (created_at);

-- Rooms hold both cards and the answer key, so only the server may touch them.
alter table public.rooms enable row level security;
revoke all on public.rooms from anon, authenticated;
grant select, insert, update, delete on public.rooms to service_role;

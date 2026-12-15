-- GorillaTube OBS livestreaming
-- Run in the Supabase SQL Editor.

create table if not exists public.live_streams (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_name text not null,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '',
  category text not null check (category in ('Gorilla Tag','Gorilla Tag Clones','Gorilla Tag Horror','Gorilla Tag Fangames','Other')),
  room_name text not null unique,
  ingress_id text not null unique,
  ingress_url text not null,
  stream_key text not null,
  status text not null default 'waiting' check (status in ('waiting','live','ended')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);

create index if not exists live_streams_status_created_idx
  on public.live_streams(status, created_at desc);
create index if not exists live_streams_user_created_idx
  on public.live_streams(user_id, created_at desc);

alter table public.live_streams enable row level security;
revoke all on public.live_streams from anon, authenticated;

-- Prevent simultaneous active stream setups for the same channel owner.
create unique index if not exists live_streams_one_active_per_user_idx
  on public.live_streams(user_id) where status in ('waiting','live');

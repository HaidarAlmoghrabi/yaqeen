-- Yaqeen App — Persistent Storage Schema for Supabase Postgres
-- Paste this into Supabase Dashboard -> SQL Editor -> Run

create table if not exists public.presence_users (
  id text primary key,
  first_name text not null,
  last_name text not null default '',
  zone_id text not null default 'damascus',
  zone_name_ar text not null default 'دمشق',
  lat double precision not null,
  lon double precision not null,
  has_gps boolean not null default false,
  last_seen_at bigint not null,
  updated_at timestamptz not null default now(),
  phone text,
  gender text,
  age_group text,
  address text,
  created_at timestamptz default now()
);

create index if not exists idx_presence_users_last_seen
  on public.presence_users (last_seen_at desc);

create index if not exists idx_presence_users_zone
  on public.presence_users (zone_id);

create table if not exists public.announcements (
  id text primary key,
  title text not null,
  body text not null default '',
  badge text,
  image_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_announcements_created_at
  on public.announcements (created_at desc);

-- Lock down both tables with RLS (only server-side service_role key may read/write)
alter table public.presence_users enable row level security;
alter table public.announcements enable row level security;

-- Ensure the server-side service_role has explicit read/write privileges
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.presence_users to service_role;
grant select, insert, update, delete on table public.announcements to service_role;


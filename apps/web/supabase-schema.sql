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
  age integer,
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

-- Per-user location history (every app open / significant move becomes a point on the map)
create table if not exists public.user_location_history (
  id bigserial primary key,
  user_id text not null,
  first_name text not null default '',
  zone_name_ar text not null default '',
  lat double precision not null,
  lon double precision not null,
  has_gps boolean not null default false,
  address text,
  recorded_at bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_location_history_user_time
  on public.user_location_history (user_id, recorded_at desc);

alter table public.user_location_history enable row level security;
grant select, insert, update, delete on table public.user_location_history to service_role;
grant usage, select on sequence public.user_location_history_id_seq to service_role;

-- Unified push notification tokens (Web Push VAPID for iOS/browser + FCM for Android APK)
create table if not exists public.push_tokens (
  id text primary key,
  user_id text not null,
  zone_id text not null default 'damascus',
  channel text not null check (channel in ('web', 'fcm')),
  token_or_endpoint text not null,
  subscription_json text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_tokens_user on public.push_tokens (user_id);
create index if not exists idx_push_tokens_zone on public.push_tokens (zone_id);
create index if not exists idx_push_tokens_channel on public.push_tokens (channel);

alter table public.push_tokens enable row level security;
grant select, insert, update, delete on table public.push_tokens to service_role;

-- Push notification delivery & open/read receipts per user
create table if not exists public.push_receipts (
  id text primary key,
  notification_id text not null,
  user_id text not null,
  user_name text not null default '',
  title text not null,
  body text not null,
  sent_at bigint not null,
  opened_at bigint,
  channel text not null default 'web'
);

create index if not exists idx_push_receipts_notif on public.push_receipts (notification_id);
create index if not exists idx_push_receipts_user_time on public.push_receipts (user_id, sent_at desc);

alter table public.push_receipts enable row level security;
grant select, insert, update, delete on table public.push_receipts to service_role;

-- Timed Istighfar / Dhikr Challenges triggered from /admin-ads notifications
create table if not exists public.istighfar_challenges (
  id text primary key,
  phrase text not null default 'أستغفر الله العظيم وأتوب إليه',
  target_count integer not null default 100,
  points_reward integer not null default 100,
  starts_at bigint not null,
  ends_at bigint not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_points (
  user_id text primary key,
  user_name text not null default '',
  points integer not null default 0,
  challenges_completed integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.istighfar_claims (
  id text primary key,
  challenge_id text not null,
  user_id text not null,
  points_awarded integer not null default 0,
  claimed_at bigint not null
);

alter table public.istighfar_challenges enable row level security;
alter table public.user_points enable row level security;
alter table public.istighfar_claims enable row level security;

grant select, insert, update, delete on table public.istighfar_challenges to service_role;
grant select, insert, update, delete on table public.user_points to service_role;
grant select, insert, update, delete on table public.istighfar_claims to service_role;


-- Track per-user clicks on Instagram, WhatsApp, and Telegram links
create table if not exists public.social_clicks (
  id text primary key,
  user_id text not null,
  user_name text not null default '',
  platform text not null check (platform in ('instagram', 'whatsapp', 'telegram')),
  source text not null default 'app',
  clicked_at bigint not null
);

create index if not exists idx_social_clicks_user on public.social_clicks (user_id);
create index if not exists idx_social_clicks_time on public.social_clicks (clicked_at desc);

alter table public.social_clicks enable row level security;
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.social_clicks to service_role;

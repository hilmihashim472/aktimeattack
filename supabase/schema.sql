-- Run this in the Supabase project's SQL Editor. It is safe to run again,
-- and it upgrades a project that ran an older version of this file.
--
-- Security model: browsers never talk to Supabase. The app's own server uses
-- the service role key, and these tables have RLS turned on with no policies,
-- so the public anon key and any logged-in Supabase user (including users of
-- other apps in this project) can read nothing.

-- ---------- Events ----------
-- Each Time Attack event has its own details, poster, prizes and standings.
-- The one marked is_current is what the public scoreboard shows.

create table if not exists akta_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  tagline text,
  dates text,
  venue text,
  poster_url text,
  contact_phone text,
  -- { "open": [{ "title": "RM300", "detail": "+ voucher" }, ...], "ladies-kids": [...] }
  prizes jsonb not null default '{}'::jsonb,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

-- At most one current event.
create unique index if not exists akta_events_one_current on akta_events (is_current) where is_current;

alter table akta_events enable row level security;

-- ---------- Entries ----------

create table if not exists akta_leaderboard (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('open', 'ladies-kids')),
  name text not null default '---',
  time text not null default '0:00.000',
  phone text,
  created_at timestamptz not null default now()
);

-- WhatsApp bookkeeping: when the scoreboard link was sent, and the last
-- position we saw (used to detect P1-P3 players being overtaken).
alter table akta_leaderboard add column if not exists link_sent_at timestamptz;
alter table akta_leaderboard add column if not exists last_rank integer;
alter table akta_leaderboard add column if not exists event_id uuid references akta_events(id) on delete restrict;
create index if not exists akta_leaderboard_event on akta_leaderboard (event_id);

alter table akta_leaderboard enable row level security;

-- Remove the open policies from the first version of this file.
drop policy if exists "Public read access" on akta_leaderboard;
drop policy if exists "Public insert access" on akta_leaderboard;
drop policy if exists "Public update access" on akta_leaderboard;
drop policy if exists "Public delete access" on akta_leaderboard;

-- The first version broadcast every change (phone numbers included) over
-- Supabase Realtime. Live updates now come from the app server instead.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'akta_leaderboard'
  ) then
    alter publication supabase_realtime drop table akta_leaderboard;
  end if;
end $$;

-- Upgrade: entries made before events existed go into a first event, which
-- you can rename and edit in Race Control -> Events.
do $$
declare first_event uuid;
begin
  if exists (select 1 from akta_leaderboard where event_id is null) then
    select id into first_event from akta_events where is_current limit 1;
    if first_event is null then
      insert into akta_events (title, tagline, dates, venue, poster_url, contact_phone, prizes, is_current)
      values (
        'MotorManiac Festival 2026',
        'Simulator Competition. Race it. Beat it. Win it.',
        '5 & 6 Sept 2026',
        'Rooftop Level 7, MyTown KL',
        '/akpostermm.jpeg',
        '011-2629 5499',
        '{"open": [{"title": "RM300", "detail": "Astra voucher RM200 + merchandise"},
                   {"title": "RM150", "detail": "Astra voucher RM100 + merchandise"},
                   {"title": "RM50",  "detail": "Astra voucher RM50 + merchandise"}],
          "ladies-kids": [{"title": "RM300", "detail": "Astra voucher RM200 + merchandise"},
                          {"title": "RM150", "detail": "Astra voucher RM100 + merchandise"},
                          {"title": "RM50",  "detail": "Astra voucher RM50 + merchandise"}]}'::jsonb,
        true
      )
      returning id into first_event;
    end if;
    update akta_leaderboard set event_id = first_event where event_id is null;
  end if;
end $$;

-- ---------- WhatsApp log ----------

create table if not exists akta_notifications (
  id bigint generated always as identity primary key,
  entry_id uuid references akta_leaderboard(id) on delete set null,
  kind text not null,
  player_name text,
  phone text,
  message text,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);

alter table akta_notifications enable row level security;

-- ---------- Access ----------

-- Take away table access from the public roles entirely.
revoke all on akta_events from anon, authenticated;
revoke all on akta_leaderboard from anon, authenticated;
revoke all on akta_notifications from anon, authenticated;

-- The app server connects as service_role. Newer Supabase projects no longer
-- grant it access to new tables automatically, so grant it explicitly.
grant usage on schema public to service_role;
grant select, insert, update, delete on akta_events to service_role;
grant select, insert, update, delete on akta_leaderboard to service_role;
grant select, insert, update, delete on akta_notifications to service_role;
grant usage, select on sequence akta_notifications_id_seq to service_role;

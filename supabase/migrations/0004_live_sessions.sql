-- Eureka! live play: launched sessions, their players and Final Round entries.
--
-- Security model
--   * Row-level security (RLS) on all three tables. Ownership always goes through
--     games (games.host_id = auth.uid()): session -> game, and players and final
--     entries -> session -> game. A signed-in host only reaches their own rows.
--   * live_sessions.state is the host-private engine state and holds clue answers.
--   * Access is granted explicitly below: `authenticated` and `service_role` get
--     select, insert and update. No delete: players are removed by setting
--     removed_at, sessions by ending them (deleting a game still cascades).
--   * `anon` (players, the TV) gets nothing. The player and TV surfaces reach
--     these tables through server-side code only.

-- ---------------------------------------------------------------------------
-- live_sessions: one row per launch of a game.
-- ---------------------------------------------------------------------------
create table public.live_sessions (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  join_code  text not null
               constraint live_sessions_join_code_format check (join_code ~ '^[A-Z0-9]{4,8}$'),
  status     text not null default 'lobby'
               constraint live_sessions_status_values check (status in ('lobby', 'in_progress', 'ended')),
  state      jsonb not null default '{}'::jsonb
               constraint live_sessions_state_object check (jsonb_typeof(state) = 'object'),
  version    integer not null default 0
               constraint live_sessions_version_not_negative check (version >= 0),
  started_at timestamptz,
  ended_at   timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_sessions_ended_consistent check ((status = 'ended') = (ended_at is not null))
);

comment on table public.live_sessions is 'One launch of a game: join code, status and engine state.';
comment on column public.live_sessions.state is 'Host-private engine state (includes answers). Never send it to players or the TV as is.';
comment on column public.live_sessions.version is 'Optimistic concurrency: update where version matches, adding 1. Cannot go down.';

create index live_sessions_game_id_idx on public.live_sessions (game_id);

-- A code can be reused once the session that held it has ended.
create unique index live_sessions_active_join_code_key
  on public.live_sessions (join_code) where ended_at is null;

create trigger live_sessions_set_updated_at
  before update on public.live_sessions
  for each row execute function public.set_updated_at();

create or replace function public.live_sessions_keep_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version < old.version then
    raise exception 'live_sessions.version cannot go down'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger live_sessions_keep_version
  before update on public.live_sessions
  for each row execute function public.live_sessions_keep_version();

-- ---------------------------------------------------------------------------
-- session_players: who is playing in a session.
-- ---------------------------------------------------------------------------
create table public.session_players (
  id                uuid primary key default gen_random_uuid(),
  session_id        uuid not null references public.live_sessions (id) on delete cascade,
  display_name      text not null
                      constraint session_players_display_name_length
                        check (char_length(btrim(display_name)) between 1 and 40),
  -- May go negative: wrong answers take points away.
  score             integer not null default 0,
  -- A hash (or opaque random token) of the player's device id, for rejoining.
  -- Never the raw id of a person or device, and no personal data.
  device_token_hash text
                      constraint session_players_device_token_hash_length
                        check (char_length(device_token_hash) between 16 and 128),
  joined_at         timestamptz not null default now(),
  removed_at        timestamptz,
  updated_at        timestamptz not null default now(),
  -- Target for the final entries' (player_id, session_id) foreign key.
  constraint session_players_id_session_id_key unique (id, session_id)
);

comment on table public.session_players is 'A player in a live session. Removed players keep their row (removed_at).';

create index session_players_session_id_idx on public.session_players (session_id);

-- One active player per device in a session.
create unique index session_players_active_device_key
  on public.session_players (session_id, device_token_hash) where removed_at is null;

create trigger session_players_set_updated_at
  before update on public.session_players
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- session_final_entries: each player's Final Round wager and answer.
-- ---------------------------------------------------------------------------
create table public.session_final_entries (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.live_sessions (id) on delete cascade,
  player_id    uuid not null,
  wager        integer
                 constraint session_final_entries_wager_not_negative check (wager >= 0),
  answer       text not null default ''
                 constraint session_final_entries_answer_length check (char_length(answer) <= 200),
  submitted_at timestamptz,
  -- Null until the host judges it.
  result       text
                 constraint session_final_entries_result_values check (result in ('correct', 'incorrect')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Foreign keys are not limited by RLS, so tie the player to the same session.
  constraint session_final_entries_player_id_session_id_fkey
    foreign key (player_id, session_id)
    references public.session_players (id, session_id) on delete cascade,
  constraint session_final_entries_one_per_player unique (session_id, player_id)
);

comment on table public.session_final_entries is 'A player''s Final Round wager, answer and judged result (one per player).';

create trigger session_final_entries_set_updated_at
  before update on public.session_final_entries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.live_sessions         enable row level security;
alter table public.session_players       enable row level security;
alter table public.session_final_entries enable row level security;

-- live_sessions: ownership through the parent game.
create policy "Hosts can view sessions of their games"
  on public.live_sessions for select to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = live_sessions.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can launch sessions of their games"
  on public.live_sessions for insert to authenticated
  with check (exists (
    select 1 from public.games g
    where g.id = live_sessions.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update sessions of their games"
  on public.live_sessions for update to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = live_sessions.game_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.games g
    where g.id = live_sessions.game_id and g.host_id = (select auth.uid())
  ));

-- session_players: ownership through session -> game.
create policy "Hosts can view players in their sessions"
  on public.session_players for select to authenticated
  using (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_players.session_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can add players to their sessions"
  on public.session_players for insert to authenticated
  with check (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_players.session_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update players in their sessions"
  on public.session_players for update to authenticated
  using (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_players.session_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_players.session_id and g.host_id = (select auth.uid())
  ));

-- session_final_entries: ownership through session -> game.
create policy "Hosts can view final entries in their sessions"
  on public.session_final_entries for select to authenticated
  using (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_final_entries.session_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can add final entries to their sessions"
  on public.session_final_entries for insert to authenticated
  with check (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_final_entries.session_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update final entries in their sessions"
  on public.session_final_entries for update to authenticated
  using (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_final_entries.session_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_final_entries.session_id and g.host_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Explicit grants (the project does not auto-grant new tables to the API).
-- ---------------------------------------------------------------------------
-- Start from nothing for every API role (an auto-grant would include TRUNCATE,
-- which RLS does not cover), then grant only what is needed.
revoke all on public.live_sessions, public.session_players, public.session_final_entries
  from public, anon, authenticated, service_role;

grant select, insert, update
  on public.live_sessions, public.session_players, public.session_final_entries
  to authenticated, service_role;

revoke all on function public.live_sessions_keep_version() from public, anon, authenticated;

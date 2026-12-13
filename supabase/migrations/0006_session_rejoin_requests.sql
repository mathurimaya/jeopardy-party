-- Eureka! live play: requests to take over a player's spot from a new phone.
--
-- The host must approve each takeover, so a pending request is stored here and
-- survives page reloads. The new phone gets no session_players row and stays
-- unbound until the host approves.
--
-- Security model
--   * Row-level security (RLS): a signed-in host reads and resolves only the
--     requests of sessions of their own games (request -> session -> game).
--   * Access is granted explicitly below. `authenticated` may select, and may
--     update only resolution and resolved_at of a pending request.
--     `service_role` may select, insert and update. No delete.
--   * `anon` gets nothing: players reach this table only through server actions.
--   * Only a SHA-256 hash of the requesting device's id is stored, never the raw
--     value (the same form as session_players.device_token_hash).

create table public.session_rejoin_requests (
  id                uuid primary key default gen_random_uuid(),
  session_id        uuid not null references public.live_sessions (id) on delete cascade,
  -- The session_players row the new phone asks to take over.
  player_id         uuid not null,
  -- Lowercase hex SHA-256. The format check refuses a raw token.
  device_token_hash text not null
                      constraint session_rejoin_requests_device_token_hash_format
                        check (device_token_hash ~ '^[0-9a-f]{64}$'),
  requested_at      timestamptz not null default now(),
  resolution        text not null default 'pending'
                      constraint session_rejoin_requests_resolution_values
                        check (resolution in ('pending', 'approved', 'denied')),
  resolved_at       timestamptz,
  updated_at        timestamptz not null default now(),
  -- Foreign keys are not limited by RLS, so tie the player to the same session.
  constraint session_rejoin_requests_player_id_session_id_fkey
    foreign key (player_id, session_id)
    references public.session_players (id, session_id) on delete cascade,
  constraint session_rejoin_requests_resolved_consistent
    check ((resolution = 'pending') = (resolved_at is null))
);

comment on table public.session_rejoin_requests is 'A new phone''s request to take over a player, waiting for or resolved by the host.';

create index session_rejoin_requests_session_id_idx
  on public.session_rejoin_requests (session_id);

-- At most one request waiting per player.
create unique index session_rejoin_requests_one_pending_key
  on public.session_rejoin_requests (player_id) where resolution = 'pending';

create trigger session_rejoin_requests_set_updated_at
  before update on public.session_rejoin_requests
  for each row execute function public.set_updated_at();

-- A removed player's spot cannot be asked for, or handed over. A request that
-- was pending when the player was removed can still be denied.
create or replace function public.session_rejoin_requests_refuse_removed_player()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.session_players p
    where p.id = new.player_id and p.removed_at is not null
  ) then
    raise exception 'cannot rejoin as a removed player'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger session_rejoin_requests_refuse_removed_player
  before insert or update on public.session_rejoin_requests
  for each row when (new.resolution <> 'denied')
  execute function public.session_rejoin_requests_refuse_removed_player();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.session_rejoin_requests enable row level security;

create policy "Hosts can view rejoin requests in their sessions"
  on public.session_rejoin_requests for select to authenticated
  using (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_rejoin_requests.session_id and g.host_id = (select auth.uid())
  ));

-- Only a pending request can be changed, so an old denial cannot be turned into
-- an approval later.
create policy "Hosts can resolve rejoin requests in their sessions"
  on public.session_rejoin_requests for update to authenticated
  using (resolution = 'pending' and exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_rejoin_requests.session_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.live_sessions s
    join public.games g on g.id = s.game_id
    where s.id = session_rejoin_requests.session_id and g.host_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Explicit grants (the project does not auto-grant new tables to the API).
-- ---------------------------------------------------------------------------
revoke all on public.session_rejoin_requests from public, anon, authenticated, service_role;

grant select on public.session_rejoin_requests to authenticated;
grant update (resolution, resolved_at) on public.session_rejoin_requests to authenticated;
grant select, insert, update on public.session_rejoin_requests to service_role;

revoke all on function public.session_rejoin_requests_refuse_removed_player() from public, anon, authenticated;

-- purge_expired_sessions: clean-up of old live-session data.
--
-- For every live session that ended more than p_days ago (default 30) it
--   * deletes the session's players, final-round entries and rejoin requests, and
--   * clears the player data in the state column (players, final round, lock-outs,
--     buzz and double-Eureka player ids).
-- The live_sessions row stays, and games, categories and clues are never touched,
-- so hosts keep their games. It returns the number of sessions purged.
--
-- Why security definer: 0004 and 0006 give service_role select, insert and update
-- only (no delete) on these tables. The function runs as its owner to do the
-- deletes, and search_path is empty so every name below is schema-qualified.
--
-- Safe to run again: a session is counted only while it still has players,
-- entries, requests or player data in state, so a second run returns 0.
--
-- Access: service_role only. Revoked from public, anon and authenticated.

create or replace function public.purge_expired_sessions(p_days integer default 30)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_days is null or p_days < 0 then
    raise exception 'p_days must be zero or more' using errcode = '22023';
  end if;

  -- Ended sessions older than p_days that still hold player data.
  select coalesce(array_agg(s.id), '{}')
    into v_ids
    from public.live_sessions s
   where s.status = 'ended'
     and s.ended_at < now() - make_interval(days => p_days)
     and (
       exists (select 1 from public.session_players p where p.session_id = s.id)
       or exists (select 1 from public.session_final_entries e where e.session_id = s.id)
       or exists (select 1 from public.session_rejoin_requests r where r.session_id = s.id)
       or coalesce(jsonb_array_length(
            case when jsonb_typeof(s.state -> 'players') = 'array' then s.state -> 'players' end
          ), 0) > 0
       or s.state ? 'final'
       or coalesce(jsonb_array_length(
            case when jsonb_typeof(s.state -> 'lockedOutPlayerIds') = 'array' then s.state -> 'lockedOutPlayerIds' end
          ), 0) > 0
       or jsonb_typeof(s.state -> 'buzz') = 'object'
       or jsonb_typeof(s.state -> 'doubleEureka') = 'object'
     );

  delete from public.session_rejoin_requests where session_id = any (v_ids);
  delete from public.session_final_entries where session_id = any (v_ids);
  delete from public.session_players where session_id = any (v_ids);

  -- Clear player data; version is left alone (a trigger forbids lowering it).
  update public.live_sessions
     set state = (case when state ? 'players' then jsonb_set(state, '{players}', '[]'::jsonb) else state end
                  - 'final')
                 || case when state ? 'lockedOutPlayerIds'
                         then jsonb_build_object('lockedOutPlayerIds', '[]'::jsonb) else '{}'::jsonb end
                 || case when state ? 'buzz'
                         then jsonb_build_object('buzz', null) else '{}'::jsonb end
                 || case when state ? 'doubleEureka'
                         then jsonb_build_object('doubleEureka', null) else '{}'::jsonb end
   where id = any (v_ids);

  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

comment on function public.purge_expired_sessions(integer) is
  'Deletes players, final entries and rejoin requests of sessions ended more than p_days ago and clears player data in state. Returns the count. service_role only.';

-- ---------------------------------------------------------------------------
-- Explicit grants: service_role only.
-- ---------------------------------------------------------------------------
revoke all on function public.purge_expired_sessions(integer)
  from public, anon, authenticated, service_role;

grant execute on function public.purge_expired_sessions(integer)
  to service_role;

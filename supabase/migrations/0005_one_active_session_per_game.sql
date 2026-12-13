-- A game has at most one session that has not ended. Launch reuses that session;
-- this index also covers two launches arriving at the same moment.
--
-- An index only: no new table or function, so no new grants are needed.
--
-- If it fails because duplicates already exist, end the older sessions first
-- (set status = 'ended' and ended_at = now()), then run it again.
create unique index live_sessions_one_active_per_game_key
  on public.live_sessions (game_id) where ended_at is null;

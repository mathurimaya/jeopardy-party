-- Eureka!: limit the Double Eureka! cells a game can have, per round.
--
-- At most 1 in Round 1 and 2 in Round 2 (the same numbers as
-- DOUBLE_EUREKA_COUNTS in src/lib/game/rules.ts). The editor checks this first;
-- these triggers are the backstop, so two tabs saving at once can't both get in.
--
-- Fewer than the limit is allowed. Rows already in the table are not checked.
--
-- No new grants and no policy changes: both functions run as the caller, so
-- row-level security still decides which rows they can see.

-- ---------------------------------------------------------------------------
-- A clue being flagged, or a flagged clue being added or moved.
-- ---------------------------------------------------------------------------
create or replace function public.game_clues_limit_double_eureka()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_game_id uuid;
  v_round   smallint;
  v_limit   integer;
  v_chosen  integer;
begin
  -- Already counted: nothing changes.
  if tg_op = 'UPDATE' then
    if old.is_double_eureka and old.category_id = new.category_id then
      return new;
    end if;
  end if;

  -- Held until commit, so the category can't move round while this is counted.
  select c.game_id, c.round into v_game_id, v_round
  from public.game_categories c
  where c.id = new.category_id
  for share;

  -- No such category, or another host's: the foreign key and RLS refuse it.
  if not found then
    return new;
  end if;

  -- One writer at a time per game until commit, so the count below is current.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('double_eureka:' || v_game_id::text, 0));

  v_limit := case v_round when 1 then 1 else 2 end;

  select count(*) into v_chosen
  from public.game_clues q
  join public.game_categories c on c.id = q.category_id
  where c.game_id = v_game_id and c.round = v_round and q.is_double_eureka and q.id <> new.id;

  if v_chosen >= v_limit then
    raise exception 'game_clues_double_eureka_limit: Round % allows % Double Eureka! cell(s)', v_round, v_limit
      using errcode = 'check_violation', constraint = 'game_clues_double_eureka_limit';
  end if;
  return new;
end;
$$;

comment on function public.game_clues_limit_double_eureka() is
  'Refuses a Double Eureka! clue beyond the per-round limit of its game.';

create trigger game_clues_limit_double_eureka
  before insert or update of is_double_eureka, category_id on public.game_clues
  for each row when (new.is_double_eureka)
  execute function public.game_clues_limit_double_eureka();

-- ---------------------------------------------------------------------------
-- A whole category moved to another round or game, taking its flags with it.
-- ---------------------------------------------------------------------------
create or replace function public.game_categories_limit_double_eureka()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_limit  integer;
  v_moving integer;
  v_chosen integer;
begin
  select count(*) into v_moving
  from public.game_clues q
  where q.category_id = old.id and q.is_double_eureka;

  if v_moving = 0 then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('double_eureka:' || new.game_id::text, 0));

  v_limit := case new.round when 1 then 1 else 2 end;

  select count(*) into v_chosen
  from public.game_clues q
  join public.game_categories c on c.id = q.category_id
  where c.game_id = new.game_id and c.round = new.round and q.is_double_eureka and c.id <> old.id;

  if v_chosen + v_moving > v_limit then
    raise exception 'game_clues_double_eureka_limit: Round % allows % Double Eureka! cell(s)', new.round, v_limit
      using errcode = 'check_violation', constraint = 'game_clues_double_eureka_limit';
  end if;
  return new;
end;
$$;

comment on function public.game_categories_limit_double_eureka() is
  'Refuses moving a category when its Double Eureka! clues would break the per-round limit.';

create trigger game_categories_limit_double_eureka
  before update of round, game_id on public.game_categories
  for each row when (new.round is distinct from old.round or new.game_id is distinct from old.game_id)
  execute function public.game_categories_limit_double_eureka();

revoke all on function public.game_clues_limit_double_eureka() from public, anon, authenticated;
revoke all on function public.game_categories_limit_double_eureka() from public, anon, authenticated;

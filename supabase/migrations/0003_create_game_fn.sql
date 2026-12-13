-- Create a game and its whole board in one step.
--
-- The New game form (src/app/games/new/) generates a board in the app and hands
-- it to public.create_game as JSON. The function inserts the game, its
-- categories, clues and optional Final Round in a single transaction: if any
-- insert fails, nothing is kept, so a half-built game can never remain.
--
-- Security model
--   * SECURITY INVOKER (the default): it runs as the signed-in host, so the
--     row-level security policies from 0001 still apply to every insert.
--   * It takes no host id. games.host_id defaults to auth.uid(), and RLS
--     refuses a row owned by anyone else.
--   * Only `authenticated` may call it. The project does not auto-grant, and
--     functions are executable by PUBLIC by default, so that is revoked first.
--   * search_path is pinned to '' and every name is schema-qualified.
--
-- Double submit
--   The form carries a one-time request id. A second call with the same id from
--   the same host returns the first game instead of creating another one.

-- ---------------------------------------------------------------------------
-- games.create_request_id: the form's one-time id, unique per host.
-- ---------------------------------------------------------------------------
alter table public.games add column create_request_id uuid;

comment on column public.games.create_request_id is
  'One-time id from the New game form, so a double submit creates one game.';

create unique index games_host_create_request_id_key
  on public.games (host_id, create_request_id);

-- ---------------------------------------------------------------------------
-- create_game(name, date, rounds, final round, request id, board) -> game id
--
-- p_board is the app's Board shape (src/lib/game/generate-board.ts):
--   { "rounds": [ { "round": 1, "categories": [ { "title": "...",
--       "clues": [ { "row": 0, "value": 200, "clue": "...", "answer": "...",
--                    "isDoubleEureka": false } ] } ] } ],
--     "finalClue": { "category": "...", "clue": "...", "answer": "..." } | null }
-- A category's position is its index in the round's categories array.
-- ---------------------------------------------------------------------------
create or replace function public.create_game(
  p_name                text,
  p_scheduled_date      date,
  p_round_count         smallint,
  p_final_round_enabled boolean,
  p_request_id          uuid,
  p_board               jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_host_id     uuid := auth.uid();
  v_game_id     uuid;
  v_round       jsonb;
  v_category    jsonb;
  v_position    bigint;
  v_category_id uuid;
  v_final       jsonb := p_board -> 'finalClue';
begin
  if v_host_id is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if p_request_id is null then
    raise exception 'A request id is required.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_board -> 'rounds') is distinct from 'array'
     or jsonb_array_length(p_board -> 'rounds') <> p_round_count then
    raise exception 'The board does not match the number of rounds.' using errcode = '22023';
  end if;
  if p_final_round_enabled <> (coalesce(jsonb_typeof(v_final), 'null') = 'object') then
    raise exception 'The board does not match the Final Round setting.' using errcode = '22023';
  end if;

  insert into public.games (name, scheduled_date, round_count, final_round_enabled, create_request_id)
  values (btrim(p_name), p_scheduled_date, p_round_count, p_final_round_enabled, p_request_id)
  on conflict (host_id, create_request_id) do nothing
  returning id into v_game_id;

  -- Same request id again (double submit): hand back the game already created.
  if v_game_id is null then
    select g.id into v_game_id
    from public.games g
    where g.host_id = v_host_id and g.create_request_id = p_request_id;
    return v_game_id;
  end if;

  for v_round in select value from jsonb_array_elements(p_board -> 'rounds') loop
    for v_category, v_position in
      select value, ordinality - 1 from jsonb_array_elements(v_round -> 'categories') with ordinality
    loop
      insert into public.game_categories (game_id, round, position, title)
      values (v_game_id, (v_round ->> 'round')::smallint, v_position, v_category ->> 'title')
      returning id into v_category_id;

      insert into public.game_clues (category_id, row, value, clue_text, answer, is_double_eureka)
      select v_category_id,
             (c ->> 'row')::smallint,
             (c ->> 'value')::integer,
             c ->> 'clue',
             c ->> 'answer',
             coalesce((c ->> 'isDoubleEureka')::boolean, false)
      from jsonb_array_elements(v_category -> 'clues') as c;
    end loop;
  end loop;

  if p_final_round_enabled then
    insert into public.game_final_rounds (game_id, category, clue_text, answer)
    values (v_game_id, v_final ->> 'category', v_final ->> 'clue', v_final ->> 'answer');
  end if;

  return v_game_id;
end;
$$;

comment on function public.create_game(text, date, smallint, boolean, uuid, jsonb) is
  'Creates a game owned by the caller with its full board, atomically.';

-- ---------------------------------------------------------------------------
-- Explicit grants: signed-in hosts only (still limited by RLS inside).
-- ---------------------------------------------------------------------------
revoke all on function public.create_game(text, date, smallint, boolean, uuid, jsonb)
  from public, anon, authenticated;

grant execute on function public.create_game(text, date, smallint, boolean, uuid, jsonb)
  to authenticated;

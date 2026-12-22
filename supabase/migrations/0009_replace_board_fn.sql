-- Replace a game's whole board with a freshly generated one, in one transaction.
--
-- "New board..." in Settings builds a new board in the app (generateBoard) and
-- hands it to public.replace_board as JSON. Doing the delete and the inserts as
-- separate requests could leave a half-empty board if one failed part-way; as
-- one function call it is all or nothing.
--
-- p_board is the app's Board shape, the same as create_game takes (0003):
--   { "rounds": [ { "round": 1, "categories": [ { "title": "...",
--       "clues": [ { "row": 0, "value": 200, "clue": "...", "answer": "...",
--                    "isDoubleEureka": false } ] } ] } ],
--     "finalClue": { "category": "...", "clue": "...", "answer": "..." } }
-- The Final Round clue is always supplied and always replaces the stored one;
-- games.final_round_enabled is never changed, so a game with the Final Round off
-- keeps the new clue stored (hidden), ready for when it is turned on.
--
-- Security model
--   * SECURITY INVOKER: it runs as the signed-in host, so the row-level
--     security policies from 0001 still decide which rows can be read, deleted
--     and inserted. Another host's game is not visible, so the call raises and
--     changes nothing.
--   * It takes no host id. Ownership comes from auth.uid() through RLS.
--   * It refuses while a session for the game is live, so players never see the
--     board change mid-game.
--   * Only `authenticated` may call it. The project does not auto-grant, and
--     functions are executable by PUBLIC by default, so that is revoked first.
--   * search_path is pinned to '' and every name is schema-qualified.

create or replace function public.replace_board(
  p_game_id     uuid,
  p_round_count smallint,
  p_board       jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_round       jsonb;
  v_category    jsonb;
  v_position    bigint;
  v_category_id uuid;
  v_final       jsonb := p_board -> 'finalClue';
  v_found       uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if p_round_count is null or p_round_count not in (1, 2) then
    raise exception 'A game has 1 or 2 rounds.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_board -> 'rounds') is distinct from 'array'
     or jsonb_array_length(p_board -> 'rounds') <> p_round_count then
    raise exception 'The board does not match the number of rounds.' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(v_final), 'null') <> 'object' then
    raise exception 'The board needs a Final Round clue.' using errcode = '22023';
  end if;

  -- Row-level security hides another host's game, so it is "not found" too.
  select g.id into v_found from public.games g where g.id = p_game_id for update;
  if v_found is null then
    raise exception 'Game not found.' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.live_sessions s
    where s.game_id = p_game_id and s.ended_at is null
  ) then
    raise exception 'This game is live right now.' using errcode = '55006';
  end if;

  -- Clues go with their categories (on delete cascade).
  delete from public.game_categories where game_id = p_game_id;
  delete from public.game_final_rounds where game_id = p_game_id;

  for v_round in select value from jsonb_array_elements(p_board -> 'rounds') loop
    for v_category, v_position in
      select value, ordinality - 1 from jsonb_array_elements(v_round -> 'categories') with ordinality
    loop
      insert into public.game_categories (game_id, round, position, title)
      values (p_game_id, (v_round ->> 'round')::smallint, v_position, v_category ->> 'title')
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

  insert into public.game_final_rounds (game_id, category, clue_text, answer)
  values (p_game_id, v_final ->> 'category', v_final ->> 'clue', v_final ->> 'answer');

  update public.games set round_count = p_round_count where id = p_game_id;
end;
$$;

comment on function public.replace_board(uuid, smallint, jsonb) is
  'Replaces a game''s categories, clues and Final Round clue with a new board, atomically. Refused while a session is live.';

-- ---------------------------------------------------------------------------
-- Explicit grants: signed-in hosts only (still limited by RLS inside).
-- ---------------------------------------------------------------------------
revoke all on function public.replace_board(uuid, smallint, jsonb)
  from public, anon, authenticated;

grant execute on function public.replace_board(uuid, smallint, jsonb)
  to authenticated;

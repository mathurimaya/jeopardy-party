-- Save the theme and difficulty on each game.
--
-- games gets four columns, filled in when a game is created (New game, or a
-- typed theme) and when its board is rebuilt (Change theme):
--   * pack        which clues filled the board ('regular', 'christmas', ...,
--                 or 'custom' for a typed theme)
--   * theme_text  the typed theme, only for a custom board
--   * difficulty  mixed, easy, medium or hard
--   * mix_classic whether classic trivia was mixed in (no screen sets it yet)
--
-- The pack has a format check, not a list of names, so a new theme needs no
-- migration. Games made before this file read as regular / mixed, because the
-- real choice was never stored.
--
-- The settings travel inside p_board ("settings": { "pack", "themeText",
-- "difficulty", "mixClassic" }), so both functions keep their signatures. The
-- app can be deployed before this file is applied: the old functions ignore
-- the extra key.
--
-- Row-level security from 0001 (the owner only) already covers the new columns.
-- Mathuri applies this file; nothing here runs on its own.

-- ---------------------------------------------------------------------------
-- 1. The columns
-- ---------------------------------------------------------------------------
alter table public.games
  add column pack text not null default 'regular'
    constraint games_pack_format
      check (char_length(pack) <= 40 and pack ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column theme_text text
    constraint games_theme_text_length
      check (char_length(theme_text) between 1 and 200),
  add column difficulty text not null default 'mixed'
    constraint games_difficulty_allowed
      check (difficulty in ('mixed', 'easy', 'medium', 'hard')),
  add column mix_classic boolean not null default false;

comment on column public.games.pack is
  'Which clues filled the board: a starter pack id, or custom for a typed theme.';
comment on column public.games.theme_text is
  'The theme the host typed, for a custom board; null otherwise.';
comment on column public.games.difficulty is
  'How hard the categories were asked to be: mixed, easy, medium or hard.';
comment on column public.games.mix_classic is
  'Whether classic trivia categories were mixed into the theme.';

revoke all on public.games from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.games to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. create_game (0003), now also saving the settings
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
  v_settings    jsonb := p_board -> 'settings';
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

  insert into public.games (
    name, scheduled_date, round_count, final_round_enabled, create_request_id,
    pack, theme_text, difficulty, mix_classic
  )
  values (
    btrim(p_name), p_scheduled_date, p_round_count, p_final_round_enabled, p_request_id,
    coalesce(v_settings ->> 'pack', 'regular'),
    v_settings ->> 'themeText',
    coalesce(v_settings ->> 'difficulty', 'mixed'),
    coalesce((v_settings ->> 'mixClassic')::boolean, false)
  )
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
  'Creates a game owned by the caller with its full board and settings, atomically.';

revoke all on function public.create_game(text, date, smallint, boolean, uuid, jsonb)
  from public, anon, authenticated;

grant execute on function public.create_game(text, date, smallint, boolean, uuid, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. replace_board (0009), now also saving the settings
-- ---------------------------------------------------------------------------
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
  v_settings    jsonb := p_board -> 'settings';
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

  -- Without settings (app code from before this migration) the stored ones stay.
  if jsonb_typeof(v_settings) = 'object' then
    update public.games
    set pack        = coalesce(v_settings ->> 'pack', 'regular'),
        -- No theme text means a listed theme, so an old typed theme is cleared.
        theme_text  = v_settings ->> 'themeText',
        difficulty  = coalesce(v_settings ->> 'difficulty', 'mixed'),
        mix_classic = coalesce((v_settings ->> 'mixClassic')::boolean, false)
    where id = p_game_id;
  end if;
end;
$$;

comment on function public.replace_board(uuid, smallint, jsonb) is
  'Replaces a game''s categories, clues, Final Round clue and theme settings with a new board, atomically. Refused while a session is live.';

revoke all on function public.replace_board(uuid, smallint, jsonb)
  from public, anon, authenticated;

grant execute on function public.replace_board(uuid, smallint, jsonb)
  to authenticated;

-- Eureka! games schema: games, their categories and clues, and the Final Round.
--
-- Security model
--   * Every table has row-level security (RLS). A signed-in host can only see and
--     change rows that belong to their own games (games.host_id = auth.uid()).
--     Child tables check ownership through games, never on their own.
--   * The project does not auto-grant new tables to the API, so access is granted
--     explicitly below: `authenticated` (signed-in hosts, still limited by RLS) and
--     `service_role` (server-only admin). `anon` (signed-out visitors, players, the
--     TV) gets nothing: clue answers must never be readable without signing in.
--   * Player and live-session tables are deliberately not here.

-- ---------------------------------------------------------------------------
-- Shared helper: keep updated_at current on every update.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- games: one row per game a host has scheduled.
-- ---------------------------------------------------------------------------
create table public.games (
  id                  uuid primary key default gen_random_uuid(),
  host_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  name                text not null
                        constraint games_name_length check (char_length(btrim(name)) between 1 and 120),
  scheduled_date      date not null,
  round_count         smallint not null default 2
                        constraint games_round_count_range check (round_count between 1 and 2),
  final_round_enabled boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.games is 'A host''s game: name, date and format. Owned by host_id.';

create index games_host_id_scheduled_date_idx on public.games (host_id, scheduled_date);

create trigger games_set_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- game_categories: six per regular round (positions 0-5, left to right).
-- ---------------------------------------------------------------------------
create table public.game_categories (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  round      smallint not null
               constraint game_categories_round_range check (round between 1 and 2),
  position   smallint not null
               constraint game_categories_position_range check (position between 0 and 5),
  title      text not null default ''
               constraint game_categories_title_length check (char_length(title) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint game_categories_unique_slot unique (game_id, round, position)
);

comment on table public.game_categories is 'A board column: one category in a round of a game.';

create trigger game_categories_set_updated_at
  before update on public.game_categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- game_clues: five per category (rows 0-4, easiest to hardest). One row per
-- clue so the board editor can update a single clue.
-- ---------------------------------------------------------------------------
create table public.game_clues (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.game_categories (id) on delete cascade,
  row              smallint not null
                     constraint game_clues_row_range check (row between 0 and 4),
  value            integer not null
                     constraint game_clues_value_positive check (value > 0),
  clue_text        text not null default ''
                     constraint game_clues_clue_text_length check (char_length(clue_text) <= 500),
  answer           text not null default ''
                     constraint game_clues_answer_length check (char_length(answer) <= 200),
  is_double_eureka boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint game_clues_unique_cell unique (category_id, row)
);

comment on table public.game_clues is 'A board cell: clue, answer, value and Double Eureka! flag.';
comment on column public.game_clues.is_double_eureka is 'True when this cell is a Double Eureka! (wager) clue.';

create trigger game_clues_set_updated_at
  before update on public.game_clues
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- game_final_rounds: at most one per game, used when final_round_enabled.
-- ---------------------------------------------------------------------------
create table public.game_final_rounds (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null unique references public.games (id) on delete cascade,
  category   text not null default ''
               constraint game_final_rounds_category_length check (char_length(category) <= 100),
  clue_text  text not null default ''
               constraint game_final_rounds_clue_text_length check (char_length(clue_text) <= 500),
  answer     text not null default ''
               constraint game_final_rounds_answer_length check (char_length(answer) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.game_final_rounds is 'The Final Round clue for a game (one per game).';

create trigger game_final_rounds_set_updated_at
  before update on public.game_final_rounds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.games             enable row level security;
alter table public.game_categories   enable row level security;
alter table public.game_clues        enable row level security;
alter table public.game_final_rounds enable row level security;

-- games: a host sees and changes only their own games, and cannot create a game
-- for someone else or hand one over (WITH CHECK on insert and update).
create policy "Hosts can view their own games"
  on public.games for select to authenticated
  using (host_id = (select auth.uid()));

create policy "Hosts can create their own games"
  on public.games for insert to authenticated
  with check (host_id = (select auth.uid()));

create policy "Hosts can update their own games"
  on public.games for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

create policy "Hosts can delete their own games"
  on public.games for delete to authenticated
  using (host_id = (select auth.uid()));

-- game_categories: ownership through the parent game.
create policy "Hosts can view categories of their games"
  on public.game_categories for select to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_categories.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can add categories to their games"
  on public.game_categories for insert to authenticated
  with check (exists (
    select 1 from public.games g
    where g.id = game_categories.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update categories of their games"
  on public.game_categories for update to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_categories.game_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.games g
    where g.id = game_categories.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can delete categories of their games"
  on public.game_categories for delete to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_categories.game_id and g.host_id = (select auth.uid())
  ));

-- game_clues: ownership through category -> game.
create policy "Hosts can view clues of their games"
  on public.game_clues for select to authenticated
  using (exists (
    select 1 from public.game_categories c
    join public.games g on g.id = c.game_id
    where c.id = game_clues.category_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can add clues to their games"
  on public.game_clues for insert to authenticated
  with check (exists (
    select 1 from public.game_categories c
    join public.games g on g.id = c.game_id
    where c.id = game_clues.category_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update clues of their games"
  on public.game_clues for update to authenticated
  using (exists (
    select 1 from public.game_categories c
    join public.games g on g.id = c.game_id
    where c.id = game_clues.category_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.game_categories c
    join public.games g on g.id = c.game_id
    where c.id = game_clues.category_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can delete clues of their games"
  on public.game_clues for delete to authenticated
  using (exists (
    select 1 from public.game_categories c
    join public.games g on g.id = c.game_id
    where c.id = game_clues.category_id and g.host_id = (select auth.uid())
  ));

-- game_final_rounds: ownership through the parent game.
create policy "Hosts can view the final round of their games"
  on public.game_final_rounds for select to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_final_rounds.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can add the final round to their games"
  on public.game_final_rounds for insert to authenticated
  with check (exists (
    select 1 from public.games g
    where g.id = game_final_rounds.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can update the final round of their games"
  on public.game_final_rounds for update to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_final_rounds.game_id and g.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.games g
    where g.id = game_final_rounds.game_id and g.host_id = (select auth.uid())
  ));

create policy "Hosts can delete the final round of their games"
  on public.game_final_rounds for delete to authenticated
  using (exists (
    select 1 from public.games g
    where g.id = game_final_rounds.game_id and g.host_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Explicit grants (the project does not auto-grant new tables to the API).
-- ---------------------------------------------------------------------------
-- Start from nothing for every API role, so the result is the same whether or
-- not a project auto-grants new tables (that default would include TRUNCATE,
-- which RLS does not cover), then grant only what each role needs.
revoke all on public.games, public.game_categories, public.game_clues, public.game_final_rounds
  from public, anon, authenticated, service_role;

grant select, insert, update, delete
  on public.games, public.game_categories, public.game_clues, public.game_final_rounds
  to authenticated, service_role;

revoke all on function public.set_updated_at() from public, anon, authenticated;

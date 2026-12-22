-- Replace a category's title and its five clues' text in one transaction.
--
-- The edit panel saves a whole column at once. Done as separate requests, a
-- failure part-way could leave the column partly replaced; as one function call
-- it is all or nothing.
--
-- p_clues is a JSON array of exactly five objects, indexed by clue row 0-4:
--   [ { "clue_text": "...", "answer": "..." }, ... ]
-- Empty strings are allowed, as they are today.
--
-- Security model
--   * SECURITY INVOKER: it runs as the signed-in host, so the row-level
--     security policies from 0001 still decide which rows can be updated. Another
--     host's category matches no row and the call raises, changing nothing.
--   * It only writes game_categories.title and game_clues.clue_text / answer.
--     It never writes value, is_double_eureka, owner or position columns.
--   * Only `authenticated` may call it. The project does not auto-grant, and
--     functions are executable by PUBLIC by default, so that is revoked first.
--   * search_path is pinned to '' and every name is schema-qualified.

create or replace function public.replace_category_content(
  p_category_id uuid,
  p_title       text,
  p_clues       jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row     smallint;
  v_clue    jsonb;
  v_updated integer;
begin
  if p_category_id is null then
    raise exception 'A category id is required.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_clues) is distinct from 'array' or jsonb_array_length(p_clues) <> 5 then
    raise exception 'A category needs exactly 5 clues.' using errcode = '22023';
  end if;

  update public.game_categories
  set title = p_title
  where id = p_category_id;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  for v_row in 0..4 loop
    v_clue := p_clues -> v_row;
    update public.game_clues
    set clue_text = v_clue ->> 'clue_text',
        answer    = v_clue ->> 'answer'
    where category_id = p_category_id and row = v_row;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then
      raise exception 'Clue row % not found.', v_row using errcode = 'P0002';
    end if;
  end loop;
end;
$$;

comment on function public.replace_category_content(uuid, text, jsonb) is
  'Replaces a category title and its five clues'' text and answers atomically. Never touches value or Double Eureka!.';

-- ---------------------------------------------------------------------------
-- Explicit grants: signed-in hosts only (still limited by RLS inside).
-- ---------------------------------------------------------------------------
revoke all on function public.replace_category_content(uuid, text, jsonb)
  from public, anon, authenticated;

grant execute on function public.replace_category_content(uuid, text, jsonb)
  to authenticated;

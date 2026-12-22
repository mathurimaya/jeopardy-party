-- Clue pictures: a column on game_clues, a private storage bucket, and policies.
--
-- A clue can show one picture on the TV. The file lives in Supabase Storage in
-- the private 'clue-media' bucket; game_clues.image_path stores where.
--
-- Path convention (the policies below depend on it):
--   <game id>/<anything else>      e.g.  3f2a.../c91b....webp
-- The first folder is the id of the game the picture belongs to. Only that
-- game's host may add, read or delete objects under it.
--
-- Security model
--   * The bucket is private (public = false): there is no public URL. The app
--     reads pictures through signed URLs it creates on the server.
--   * The bucket itself enforces a size limit (5 MiB) and the allowed image
--     types (JPEG, PNG, WebP, GIF), so a hand-made upload cannot get around
--     the client's checks.
--   * storage.objects policies (insert, select, delete) are for `authenticated`
--     only and check that the first folder of the path is a game the signed-in
--     host owns. The comparison is on text, so a path whose first folder is not
--     a uuid simply matches nothing instead of raising. The path is written objects.name on
--     purpose: inside the games subquery a bare `name` would mean games.name.
--   * No update policy: a picture is replaced by uploading a new object and
--     deleting the old one, so upsert is not allowed.
--   * Anonymous visitors (players, the TV) get no storage policy at all.
--
-- Grants
--   * game_clues keeps the table-level grants from 0001 (authenticated and
--     service_role: select, insert, update, delete; nothing for anon), which
--     cover the new column. They are repeated below so this file states them.
--   * storage.objects already carries Supabase's own privileges for
--     `authenticated`; this file adds no new privilege there, only RLS
--     policies. (The project's auto-grant is off, but that setting concerns
--     tables in public.)
--
-- Storage part: the storage schema exists on Supabase but not in the PGlite
-- test database, so the bucket and policies are wrapped in a check for
-- storage.buckets and are skipped where it is missing. On Supabase the block
-- always runs. Mathuri checks the bucket and policies in the dashboard after
-- applying (Storage > clue-media, and Storage > Policies).

-- ---------------------------------------------------------------------------
-- 1. game_clues.image_path
-- ---------------------------------------------------------------------------
alter table public.game_clues
  add column image_path text
    constraint game_clues_image_path_length
      check (char_length(image_path) between 1 and 300);

comment on column public.game_clues.image_path is
  'Path of the clue picture in the private clue-media bucket (<game id>/<file>), or null for no picture.';

revoke all on public.game_clues from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.game_clues to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Private bucket and storage policies (Supabase only)
-- ---------------------------------------------------------------------------
do $storage$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'storage schema not found: skipping the clue-media bucket and its policies';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'clue-media',
    'clue-media',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  )
  on conflict (id) do update
    set public             = false,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "Hosts can add pictures to their games" on storage.objects;
  create policy "Hosts can add pictures to their games"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'clue-media'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );

  drop policy if exists "Hosts can view pictures of their games" on storage.objects;
  create policy "Hosts can view pictures of their games"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'clue-media'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );

  drop policy if exists "Hosts can delete pictures of their games" on storage.objects;
  create policy "Hosts can delete pictures of their games"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'clue-media'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );
end
$storage$;

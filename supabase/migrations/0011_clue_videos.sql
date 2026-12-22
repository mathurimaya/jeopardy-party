-- Clue videos: a column on game_clues, a private storage bucket, and policies.
--
-- A clue can show one short video on the TV. The file lives in Supabase Storage
-- in the private 'clue-video' bucket; game_clues.video_path stores where.
-- This builds on 0010_clue_images.sql (pictures, bucket 'clue-media'). Videos get
-- their own bucket so the picture bucket keeps its small 5 MiB limit.
--
-- Path convention (the policies below depend on it):
--   <game id>/<anything else>      e.g.  3f2a.../c91b....mp4
-- The first folder is the id of the game the video belongs to. Only that game's
-- host may add, read or delete objects under it.
--
-- One media item per clue: a clue may have a picture or a video, not both
-- (game_clues_one_media check).
--
-- Security model
--   * The bucket is private (public = false): there is no public URL. The app
--     reads videos through signed URLs it creates on the server.
--   * The bucket itself enforces a size limit (20 MiB) and the allowed types
--     (MP4, WebM), so a hand-made upload cannot get around the client's checks.
--   * storage.objects policies (insert, select, delete) are for `authenticated`
--     only and check that the first folder of the path is a game the signed-in
--     host owns. The comparison is on text, so a path whose first folder is not
--     a uuid simply matches nothing instead of raising. objects.name is written
--     out on purpose: inside the games subquery a bare `name` would mean
--     games.name.
--   * No update policy: a video is replaced by uploading a new object and
--     deleting the old one, so upsert is not allowed.
--   * Anonymous visitors (players, the TV) get no storage policy at all.
--
-- Grants
--   * game_clues keeps the table-level grants from 0001 (authenticated and
--     service_role: select, insert, update, delete; nothing for anon), which
--     cover the new column. They are repeated below so this file states them.
--   * storage.objects already carries Supabase's own privileges for
--     `authenticated`; this file adds only RLS policies there.
--
-- Storage part: the storage schema exists on Supabase but not in the PGlite
-- test database, so the bucket and policies are wrapped in a check for
-- storage.buckets and skipped where it is missing. On Supabase the block always
-- runs. Mathuri applies this file and checks Storage > clue-video and
-- Storage > Policies in the dashboard (private, 20 MiB, video/mp4 + video/webm).

-- ---------------------------------------------------------------------------
-- 1. game_clues.video_path
-- ---------------------------------------------------------------------------
alter table public.game_clues
  add column video_path text
    constraint game_clues_video_path_length
      check (char_length(video_path) between 1 and 300);

alter table public.game_clues
  add constraint game_clues_one_media
    check (image_path is null or video_path is null);

comment on column public.game_clues.video_path is
  'Path of the clue video in the private clue-video bucket (<game id>/<file>), or null for no video.';

revoke all on public.game_clues from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.game_clues to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Private bucket and storage policies (Supabase only)
-- ---------------------------------------------------------------------------
do $storage_video$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'storage schema not found: skipping the clue-video bucket and its policies';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'clue-video',
    'clue-video',
    false,
    20971520,
    array['video/mp4', 'video/webm']
  )
  on conflict (id) do update
    set public             = false,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "Hosts can add videos to their games" on storage.objects;
  create policy "Hosts can add videos to their games"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'clue-video'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );

  drop policy if exists "Hosts can view videos of their games" on storage.objects;
  create policy "Hosts can view videos of their games"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'clue-video'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );

  drop policy if exists "Hosts can delete videos of their games" on storage.objects;
  create policy "Hosts can delete videos of their games"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'clue-video'
      and exists (
        select 1 from public.games g
        where g.id::text = (storage.foldername(objects.name))[1]
          and g.host_id = (select auth.uid())
      )
    );
end
$storage_video$;

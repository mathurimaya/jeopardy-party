-- Minimal stand-in for the parts of a Supabase database our migrations rely on,
-- so tests can run them in an in-memory Postgres (PGlite). Mirrors Supabase:
-- API roles, auth.users, and auth.uid() reading the caller's JWT claims.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
-- The role Supabase Auth uses to create and update accounts in auth.users.
create role supabase_auth_admin nologin;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id    uuid primary key,
  email text
);
grant usage on schema auth to supabase_auth_admin;
grant select, insert, update, delete on auth.users to supabase_auth_admin;

create function auth.uid() returns uuid
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;

-- Supabase's default: new tables in public are granted to every API role.
-- (Our project turns this off; migrations must be safe either way.)
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;

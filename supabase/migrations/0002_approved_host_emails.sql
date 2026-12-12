-- Invite-only host accounts: only emails on this allowlist can create an account.
--
-- Two layers:
--   1. The app checks the allowlist before sending a magic link
--      (src/lib/auth/allowlist.ts, server-only).
--   2. This migration's trigger on auth.users refuses to create (or switch to) an
--      account whose email is not approved. That holds even if someone calls
--      Supabase Auth directly with the public key, or uses the dashboard.
--
-- The allowlist is personal data, so no API role can read it except the
-- server-only service role (read-only). Approve people in the Supabase Table
-- Editor (see README "Approving a new host"). Never commit real emails here.

-- ---------------------------------------------------------------------------
-- approved_host_emails
-- ---------------------------------------------------------------------------
create table public.approved_host_emails (
  email      text primary key
               constraint approved_host_emails_email_normalized
                 check (email = lower(btrim(email)))
               constraint approved_host_emails_email_format
                 check (char_length(email) <= 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  created_at timestamptz not null default now()
);

comment on table public.approved_host_emails is
  'Emails allowed to create a host account (invite-only). Add a row to approve someone.';

-- Store emails trimmed and lowercase however they are typed, so "Jane@Example.com "
-- and "jane@example.com" are the same entry (and a second one is a duplicate).
create or replace function public.normalize_approved_host_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

create trigger approved_host_emails_normalize
  before insert or update of email on public.approved_host_emails
  for each row execute function public.normalize_approved_host_email();

-- RLS on with no policies: anon and signed-in hosts can never read or change it.
alter table public.approved_host_emails enable row level security;

revoke all on public.approved_host_emails from public, anon, authenticated, service_role;
grant select on public.approved_host_emails to service_role;

-- ---------------------------------------------------------------------------
-- Guard on auth.users: no account without an approved email.
--
-- SECURITY DEFINER so it can read the allowlist when Supabase Auth inserts the
-- user (Auth's own role has no access to the table). It only reads one table,
-- qualifies every name, and pins search_path, so it can't be redirected.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_approved_host_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or not exists (
    select 1
    from public.approved_host_emails a
    where a.email = lower(btrim(new.email))
  ) then
    raise exception 'Host sign-up is invite-only: this email is not approved.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger enforce_approved_host_email_on_insert
  before insert on auth.users
  for each row execute function public.enforce_approved_host_email();

-- Changing an account's email is held to the same rule. Other updates (sign-in
-- timestamps etc.) are unaffected, even if the email is later un-approved.
create trigger enforce_approved_host_email_on_email_change
  before update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.enforce_approved_host_email();

-- Trigger functions are not meant to be called directly by anyone.
revoke all on function public.normalize_approved_host_email() from public, anon, authenticated, service_role;
revoke all on function public.enforce_approved_host_email() from public, anon, authenticated, service_role;

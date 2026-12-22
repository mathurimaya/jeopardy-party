# Runbook: the E2E test Supabase project

The full-game specs (`tests/e2e/player-flow.spec.ts` and `tests/e2e/my-games.spec.ts`) write real rows: a game, a live session and players. They must only ever run against a separate, throwaway Supabase project, never the real one. This runbook sets that project up once and then shows how to run the specs.

Every value below in angle brackets is a placeholder. Never write a real project URL, key or email address into this file, into code, or into Stride.

## What protects the real project

- Both specs are skipped unless `E2E_PLAYER_FLOW=1`, `E2E_SUPABASE_URL` and `E2E_HOST_STORAGE_STATE` are all set.
- `tests/e2e/test-project.ts` refuses to run when the project in `E2E_SUPABASE_URL` is the one named in `.env.local`, when `.env.local` is missing, or when the saved sign-in is for any project other than the `E2E_SUPABASE_URL` one.
- So `.env.local` must exist and keep pointing at the real project. That is how the guard knows which project to refuse.

## One-time setup

1. **Create the project.** In the Supabase dashboard, create a new free project, separate from the real one. Note its reference (`<TEST_PROJECT_REF>`), its URL (`https://<TEST_PROJECT_REF>.supabase.co`), the publishable (anon) key and the secret (service role) key. Keep the keys in your shell or a password manager only.
2. **Apply every migration, in order (Mathuri).** Run all files in `supabase/migrations/` against the test project, `0001` to `0012`, in the SQL editor or with the Supabase CLI linked to the test project. Check the CLI is linked to `<TEST_PROJECT_REF>` and not the real project before running anything. The migrations carry their own explicit grants, because the Data API auto-grant is off. Notes:
   - `0010` and `0011` create the private storage buckets `clue-media` and `clue-video` and their policies. After applying, open Storage in the dashboard and confirm both buckets exist.
   - `0012` adds the purge function. The purge route needs `CRON_SECRET`, but these specs never call it, so the test project needs no `CRON_SECRET` and no cron schedule.
3. **Allow a test host.** In the Table Editor, add one row to `public.approved_host_emails` with a lowercase address you can receive mail at, for example `host-test@example.com` as the placeholder. Only addresses on this list can sign in.
4. **Set the auth URLs.** In Authentication, URL Configuration, set Site URL to `http://localhost:<PORT>` and add `http://localhost:<PORT>/auth/callback` to the Redirect URLs. Use the same `<PORT>` as in the run steps below.
5. **Fix the magic-link email template.** In Authentication, Email Templates, the Magic Link template must link to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, as in the README's host sign-in section. Without it the app's callback gets no token and sign-in fails.
6. **Make sure the email arrives.** A fresh free project sends through Supabase's built-in mail, which is rate-limited and may only deliver to members of the project team. If the link does not arrive, add the test address as a team member or configure custom SMTP on the test project.

## Each time you run

Use one shell for all of this. Shell variables override `.env.local`. `NEXT_PUBLIC_*` values are baked in when the app is built, so set them before the build starts.

```
export NEXT_PUBLIC_SUPABASE_URL=https://<TEST_PROJECT_REF>.supabase.co
export NEXT_PUBLIC_SUPABASE_ANON_KEY=<TEST_PROJECT_PUBLISHABLE_KEY>
export SUPABASE_SERVICE_ROLE_KEY=<TEST_PROJECT_SECRET_KEY>
export NEXT_PUBLIC_SITE_URL=http://localhost:<PORT>
export PORT=<FREE_PORT>
export E2E_SUPABASE_URL=https://<TEST_PROJECT_REF>.supabase.co
export E2E_HOST_STORAGE_STATE=playwright/.auth/host.json
export E2E_PLAYER_FLOW=1
```

`NEXT_PUBLIC_SITE_URL` matters: the sign-in link is built from it, so if `.env.local` sets it to the real site the emailed link would point there. `PORT` must be a free port so a dev server already running is not reused. (On Windows PowerShell use `$env:NAME = "value"` instead of `export`.)

### Capture the host sign-in (first time, and whenever it expires)

1. Start the app against the test project in the same shell: `npm run build && npm run start -- --port <PORT>`.
2. Create the folder: `mkdir -p playwright/.auth`.
3. Run `npx playwright codegen --save-storage=playwright/.auth/host.json http://localhost:<PORT>/sign-in`.
4. In the window that opens, enter the test host address and submit. Paste the emailed link into that same window. When the host's page loads, close the window to save the file.

The saved file is a live credential. `/playwright/.auth/` is already in `.gitignore`; never copy the file elsewhere or commit it. A run saves the refreshed sign-in back to the file. If a run says the sign-in was not accepted, capture a new one.

### Run the specs

Stop the app you started for capturing (the Playwright web server builds and serves its own), then:

```
npx playwright test player-flow --project=phone
```

It takes over a minute: the Final Round countdown is a real 60 seconds. The `my-games` spec runs in the `desktop` project with the same variables: `npx playwright test my-games --project=desktop`. The `player-flow` spec never cleans up: it leaves its game, live session and players in the test project, which is harmless there. The `my-games` spec deletes the games it made when it passes and leaves them when it fails.

Do not run a bare `npx playwright test` with the variables set: it would run everything in both projects.

## If it refuses to run

| Message | Meaning |
| --- | --- |
| No `.env.local` to compare against | Create `.env.local` (it names the real project, so the guard can refuse it). |
| `E2E_SUPABASE_URL` is the project in `.env.local` | You pointed it at the real project. Use the test project. |
| The saved host sign-in must be for the `E2E_SUPABASE_URL` project | The sign-in file was captured against another project. Capture it again against the test project. |
| Spec skipped | One of the three opt-in variables is missing. |

## Cleaning up

Delete `playwright/.auth/host.json` when you are done, and remove the test host row if the project is kept. The test project can be paused or deleted at any time without affecting the real one.

See also the header of `tests/e2e/player-flow.spec.ts`, which is the source for the opt-in and run steps, and the README's host sign-in and approving-a-host sections.

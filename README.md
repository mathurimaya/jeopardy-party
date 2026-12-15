# Eureka!

A party trivia game in a quiz-show style. The game plays on a TV, the host runs it from a separate control screen, and players buzz in on their phones.

Built with Next.js (TypeScript), Tailwind CSS and Supabase, and hosted on Vercel. The product docs are in [`docs/`](docs/).

## What you need

- [Node.js](https://nodejs.org/) 24 or later (`node --version` to check)
- npm (comes with Node.js)

## First-time setup

```bash
npm install                       # install the app's packages
npx playwright install chromium   # one-time: the browser used by click-through tests
cp .env.example .env.local        # then fill in real values (see below)
```

`.env.local` holds your real keys. Git ignores it, so it is never committed. `.env.example` lists every setting the app needs and explains each one. Settings starting with `NEXT_PUBLIC_` are visible in the browser. All the others are server-only. The placeholder home page runs without a `.env.local`.

## Running the app

```bash
npm run dev
```

Then open <http://localhost:3000>. The page reloads automatically as code changes.

## Checking the app

| Command | What it does |
|---|---|
| `npm test` | Runs the quick logic tests (Vitest) |
| `npm run test:e2e` | Builds the app, starts it, and clicks through it in a desktop and a phone-sized browser (Playwright) |
| `npm run lint` | Checks the code for common mistakes |
| `npm run typecheck` | Checks TypeScript types |
| `npm run build` | Makes the production build that Vercel deploys |

## Deploying (Vercel)

The app is hosted on Vercel's free Hobby plan as the project **eureka**.

- **Live address:** <https://eureka.mathurimaya.com>. Until DNS is set up, use the Vercel address <https://eureka-mauve-mu.vercel.app>.
- **How deploys happen:** every push to the `main` branch on GitHub automatically builds and publishes a new version. Vercel's **Deployments** tab shows each build and the commit it came from.
- **Manual deploy** (rarely needed): `vercel deploy --prod`.
- **Test the live site:** `PLAYWRIGHT_BASE_URL=https://eureka.mathurimaya.com npm run test:e2e` runs the click-through tests against it instead of a local build.

### Settings (environment variables)

Real values live only in Vercel: **Project eureka → Settings → Environment Variables**. They are never put in git, this README, or Stride. `.env.example` lists each setting and says which ones are server-only.

| Setting | Set in Vercel? |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Yes: `https://eureka.mathurimaya.com` (Production) |
| `NEXT_PUBLIC_SUPABASE_URL` | Add once the Supabase project exists |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Add once the Supabase project exists |
| `SUPABASE_SERVICE_ROLE_KEY` | Add once the Supabase project exists. **Server-only**: never prefix it with `NEXT_PUBLIC_` |
| `ANTHROPIC_API_KEY` | Optional: needed for AI-suggested clues. Set a spending limit in the Anthropic console too. **Server-only**: never prefix it with `NEXT_PUBLIC_` |

After changing a setting, redeploy: Deployments → latest → ⋯ → **Redeploy**.

### Custom domain: the eureka DNS record at Squarespace

The domain stays at Squarespace (no transfer). The site itself needs exactly **one** record (the other custom records there, on `resend._domainkey`, `send`, `rsend` and `_dmarc`, send sign-in emails: see "Host sign-in" below, and don't remove them):

| Type | Host | Data / Points to |
|---|---|---|
| `CNAME` | `eureka` | `9b6ad3a9be0c7339.vercel-dns-017.com` |

Steps:
1. Sign in to Squarespace and go to **Domains**, then **mathurimaya.com**, then **DNS** (or **DNS Settings**).
2. Under **Custom records**, choose **Add record**.
3. Set **Type** to `CNAME`, **Host** to `eureka`, and **Data** to `9b6ad3a9be0c7339.vercel-dns-017.com`. Save.
4. Wait. It usually takes a few minutes but can take up to 48 hours. Vercel then issues the HTTPS certificate automatically. Check progress in Vercel under **Project eureka → Settings → Domains**, or run `vercel domains verify eureka.mathurimaya.com`.

Leave every other record at Squarespace as it is. Plain `http://` visits are redirected to `https://` automatically.

### Before charging anyone

Vercel's Hobby plan is for non-commercial use only. Before Eureka! takes payments, upgrade to Vercel Pro (about $20/month) or move to a host that allows commercial use (see `docs/requirements.md` §7).

## Database (Supabase)

The database structure and its security rules live in `supabase/migrations/`, one numbered SQL file per change, applied in order. Every table has row-level security, so a host can only ever see and change their own games. Signed-out visitors get no access.

**Applying a new migration** (until we set up the Supabase command-line tool):
1. In Supabase, open **SQL Editor** and choose **New query**.
2. Paste the whole migration file and click **Run**. It should say "Success. No rows returned".
3. In **Table Editor**, each new table should appear without an "RLS disabled" warning.

`npm test` runs each migration in a throwaway in-memory database (`tests/db/`) and checks the security rules. For example, it checks that one host can't read or change another host's games.

## Host sign-in (magic links)

Hosts sign in at `/sign-in` with their email: no passwords. Only approved emails (see below) get a link; everyone else sees the same "check your email" message, so the page never reveals who the hosts are. Signed-out visitors to `/games` are sent to sign-in.

These settings must be in place or the links won't work (all done once, in dashboards; no keys go in this repo):

1. **Supabase > Authentication > URL Configuration**
   - **Site URL:** `https://eureka.mathurimaya.com`
   - **Redirect URLs:** `https://eureka.mathurimaya.com/auth/callback` and `http://localhost:3000/auth/callback`
2. **Email sender: Resend** (free plan: 100 emails/day, 3,000/month)
   - In Resend, the domain `mathurimaya.com` is verified. Its DNS records sit at Squarespace (Domains > mathurimaya.com > DNS > Custom records) on `resend._domainkey`, `send`, `rsend` and `_dmarc` only, so the main site forwarding and the `eureka` record are unaffected. Don't turn on Resend "Receiving" for this domain.
   - Resend API key `supabase-auth`: **Sending access** only, restricted to the `mathurimaya.com` domain.
   - **Supabase > Authentication > Emails > SMTP Settings:** custom SMTP on; sender `eureka@mathurimaya.com`, name `Eureka!`, host `smtp.resend.com`, port `465`, username `resend`, password = that API key.
3. **Supabase > Authentication > Emails > Templates:** in both **Confirm signup** and **Magic Link**, the button links to:

   ```html
   <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">Sign in to Eureka!</a>
   ```

   This link works in any browser, including a phone mail app's own (e.g. the Gmail app).

Things to know:

- To let a new host in, add their email to the approved list (next section). They then sign in at `/sign-in`; nobody else needs a Supabase account.
- Supabase limits auth emails (about 30 per hour with custom SMTP; see Authentication > Rate Limits). A host can request a new link once every 60 seconds.
- A link works once and expires after an hour. An old link shows a friendly "expired" message with the form to get a new one.
- If the Resend key is ever exposed, delete it in Resend, create a new **Sending access** key restricted to `mathurimaya.com`, and paste it into Supabase's SMTP password.
- **Sign out** is on My Games.

## Approving a new host

Host accounts are invite-only. Only emails on the **approved_host_emails** list can create an account. Anyone else is refused, even if they try to go around the app. Add **your own email first**, or you won't be able to sign in either.

To approve someone:
1. In Supabase, open the **Eureka!** project and choose **Table Editor** in the left sidebar.
2. Click the **approved_host_emails** table.
3. Click **Insert**, then **Insert row**.
4. In **email**, type their address, e.g. `friend@example.com`. Capitals and extra spaces are fine; it's stored lowercase. Leave **created_at** empty, and it fills itself in.
5. Click **Save**. They can now sign in with that email.

Good to know:
- **One row per address.** `jane+party@example.com` and `jane@example.com` count as different emails.
- **Errors:** if Supabase says "duplicate key", that email is already approved. If it mentions "email_format", check the address for typos.
- **Removing someone:** delete their row. That stops new sign-ups with that email but doesn't delete an account that already exists. To remove an account too, go to **Authentication → Users**.
- **Keep emails out of git.** Never put real email addresses in code or migration files. The list lives only in Supabase.
- **Opening sign-up later:** when public sign-up arrives (with paid plans, after the MVP), it's a change in one place, `src/lib/auth/allowlist.ts`, plus the matching database rule in `supabase/migrations/0002_approved_host_emails.sql`.

## Project layout

```
src/app/         Pages (host dashboard and editor, TV display, player join)
src/components/  Shared UI pieces
src/lib/         Game rules, scoring, database access
src/styles/      Theme
supabase/        Database schema and security rules
public/          Logo, sounds, images
tests/unit/      Vitest logic tests
tests/e2e/       Playwright click-through tests
docs/            Requirements and decisions
```

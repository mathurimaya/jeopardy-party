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

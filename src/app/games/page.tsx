import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { LaunchButton } from "@/app/games/[gameId]/launch-button";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { describeFormat, formatShortDate } from "@/lib/games/format";
import { listGames, type GameListItem } from "@/lib/games/queries";
import { createClient } from "@/lib/supabase/server";
import { GameActions } from "./game-actions";

export const metadata: Metadata = { title: pageTitle("My Games") };

async function HostHeader() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold">My Games</h1>
      <div className="flex items-center gap-3 text-sm text-muted">
        {host.email && <span>{host.email}</span>}
        <form action={signOut}>
          <button type="submit" className="rounded-full border border-muted/40 px-4 py-1.5 hover:border-accent">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

async function GameList() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  let games: GameListItem[];
  try {
    games = await listGames(await createClient());
  } catch (error) {
    console.error("[my-games]", error instanceof Error ? error.message : error);
    return (
      <p role="alert" className="text-accent">
        Your games couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }

  if (games.length === 0) {
    return (
      <div className="space-y-2 rounded-2xl border border-dashed border-muted/40 px-6 py-8 text-center">
        <p className="text-lg font-semibold">No games yet</p>
        <p className="text-muted">Create your first game with New game. Its board is filled in for you.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3" aria-label="Your games">
      {games.map((game) => (
        <li key={game.id} className="space-y-2">
          <Link
            href={`/games/${game.id}`}
            className="block rounded-2xl border border-muted/30 bg-white/5 px-5 py-4 hover:border-accent"
          >
            <span id={`game-name-${game.id}`} className="block text-lg font-semibold break-words">
              {game.name} · {formatShortDate(game.scheduled_date)}
            </span>
            <span className="text-sm text-muted">{describeFormat(game.round_count, game.final_round_enabled)}</span>
          </Link>
          <div className="flex flex-wrap items-start gap-2">
            <LaunchButton gameId={game.id} gameName={game.name} />
            {/* The game is named in the description, so the link's own name stays unambiguous next to the game link. */}
            <Link
              href={`/games/${game.id}/edit`}
              aria-describedby={`game-name-${game.id}`}
              className="rounded-full border border-muted/40 px-4 py-1.5 text-sm hover:border-accent"
            >
              Edit board
            </Link>
            <GameActions gameId={game.id} gameName={game.name} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function MyGamesPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <HostHeader />
        <Link
          href="/games/new"
          className="self-start rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background"
        >
          New game
        </Link>
        <GameList />
      </Suspense>
    </main>
  );
}

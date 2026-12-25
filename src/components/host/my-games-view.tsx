import Link from "next/link";
import { LaunchButton } from "@/app/games/[gameId]/launch-button";
import { EndGameButton } from "@/app/games/end-game-button";
import { GameActions } from "@/app/games/game-actions";
import { HostTopBar } from "@/components/host/host-top-bar";
import { buttonClass, Pill } from "@/components/ui/button";
import { describeFormat, formatShortDate } from "@/lib/games/format";
import type { GameListEntry } from "@/lib/games/queries";

/**
 * The My Games page from plain props (host-my-games.png). `games` is null when
 * the list couldn't be loaded. The server page and the dev preview share it.
 */
export function MyGamesView({
  email,
  games,
  signOutAction,
}: {
  email: string | null;
  games: GameListEntry[] | null;
  signOutAction?: () => Promise<void>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <HostTopBar email={email} signOutAction={signOutAction} />
      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-8 px-6 py-11">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-host-title leading-none font-normal tracking-[0.01em]">My Games</h1>
          <Link href="/games/new" className={buttonClass("primary", "md", "px-[30px] py-[14px] text-[1.5rem]")}>
            + New game
          </Link>
        </div>
        <GameList games={games} />
      </main>
    </div>
  );
}

function GameList({ games }: { games: GameListEntry[] | null }) {
  if (games === null) {
    return (
      <p role="alert" className="text-bright-amber">
        Your games couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }

  if (games.length === 0) {
    return (
      <div className="space-y-2 rounded-card px-6 py-10 text-center shadow-[inset_0_0_0_2px_var(--french-blue)]">
        <p className="font-display text-host-panel-heading font-normal tracking-[0.02em]">No games yet</p>
        <p className="text-text-soft">Create your first game with New game. Its board is filled in for you.</p>
      </div>
    );
  }

  return (
    <ul className="grid gap-[18px]" aria-label="Your games">
      {games.map((game) => (
        <li
          key={game.id}
          className="grid items-center gap-x-6 gap-y-4 rounded-card bg-blue-card px-7 py-6 shadow-[inset_0_0_0_3px_var(--french-blue)] md:grid-cols-[1fr_auto]"
        >
          <Link href={`/games/${game.id}`} className="block min-w-0 hover:underline">
            <span
              id={`game-name-${game.id}`}
              className="block font-display text-[2.125rem] leading-[1.1] font-normal tracking-[0.01em] break-words"
            >
              {game.name}
            </span>
            <span className="mt-2 flex flex-wrap gap-x-[18px] text-[1.0625rem] text-text-soft">
              <span className="text-golden-orange">{formatShortDate(game.scheduled_date)}</span>
              <span>{describeFormat(game.round_count, game.final_round_enabled)}</span>
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            {game.live && <Pill tone="live">Live</Pill>}
            <LaunchButton gameId={game.id} gameName={game.name} />
            <Link
              href={`/games/${game.id}`}
              aria-describedby={`game-name-${game.id}`}
              className={buttonClass("secondary", "sm")}
            >
              Edit board
            </Link>
            {game.live && <EndGameButton gameId={game.id} gameName={game.name} />}
            <GameActions gameId={game.id} gameName={game.name} />
          </div>
        </li>
      ))}
    </ul>
  );
}

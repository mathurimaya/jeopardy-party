import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { HostTopBar } from "@/components/host/host-top-bar";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { describeFormat, formatLongDate, formatValue } from "@/lib/games/format";
import { isPastDate } from "@/lib/games/get-game";
import { getGameWithBoard, type BoardRoundView, type FinalRoundView } from "@/lib/games/queries";
import { createClient } from "@/lib/supabase/server";
import { LaunchButton } from "./launch-button";

export const metadata: Metadata = { title: pageTitle("Game") };

/*
 * The host's read-only view of one game. It shows answers, so it is only for
 * the signed-in owner: never reuse it for the TV display or a player screen.
 */

function RoundBoard({ round }: { round: BoardRoundView }) {
  return (
    <section aria-labelledby={`round-${round.round}`} className="space-y-4">
      <h2 id={`round-${round.round}`} className="font-display text-host-panel-heading font-normal tracking-[0.02em]">
        Round {round.round}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {round.categories.map((category) => (
          <article key={category.position} className="rounded-card bg-blue-card shadow-[inset_0_0_0_3px_var(--french-blue)] p-5">
            <h3 className="mb-4 inline-block max-w-full rounded-[12px] bg-cayenne-red px-4 py-2 font-display text-host-category leading-none font-normal tracking-[0.02em] break-words">
              {category.title}
            </h3>
            <ol className="space-y-3">
              {category.clues.map((clue) => (
                <li key={clue.row} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="number-shadow font-display text-host-value font-normal text-golden-orange">
                      {formatValue(clue.value)}
                    </span>
                    {clue.is_double_eureka && (
                      <span className="rounded-full bg-celebration px-3 py-1 font-display text-sm font-normal tracking-[0.02em] text-bright-amber">
                        Double Eureka!
                      </span>
                    )}
                  </div>
                  <p className="text-sm break-words">{clue.clue_text}</p>
                  <p className="text-sm break-words text-text-soft">
                    Answer: <span className="text-foreground">{clue.answer}</span>
                  </p>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </section>
  );
}

function FinalRoundCard({ finalRound }: { finalRound: FinalRoundView }) {
  return (
    <section aria-labelledby="final-round" className="space-y-4">
      <h2 id="final-round" className="font-display text-host-panel-heading font-normal tracking-[0.02em]">
        Final Round
      </h2>
      <article className="space-y-3 rounded-card bg-blue-card shadow-[inset_0_0_0_3px_var(--french-blue)] p-5">
        <h3 className="inline-block max-w-full rounded-[12px] bg-cayenne-red px-4 py-2 font-display text-host-category leading-none font-normal tracking-[0.02em] break-words">
          {finalRound.category}
        </h3>
        <p className="break-words">{finalRound.clue_text}</p>
        <p className="break-words text-text-soft">
          Answer: <span className="text-foreground">{finalRound.answer}</span>
        </p>
      </article>
    </section>
  );
}

function GameShell({ email, children }: { email?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <HostTopBar
        email={email}
        signOutAction={email === undefined ? undefined : signOut}
        crumb={
          <Link href="/games" className="hover:text-bright-amber">
            ← My Games
          </Link>
        }
      />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}

async function GameDetails({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  let result: Awaited<ReturnType<typeof getGameWithBoard>>;
  try {
    result = await getGameWithBoard(await createClient(), gameId);
  } catch (error) {
    console.error("[game-page]", error instanceof Error ? error.message : error);
    return (
      <GameShell email={host.email}>
        <p role="alert" className="text-bright-amber">
          This game couldn&apos;t be loaded. Please refresh the page.
        </p>
      </GameShell>
    );
  }
  // notFound() and redirect() throw, so they stay outside the try/catch.
  if (!result) notFound();
  const { game, rounds, finalRound } = result;

  const today = new Date().toISOString().slice(0, 10);
  return (
    <GameShell email={host.email}>
      <header className="space-y-2">
        <h1 className="font-display text-host-title leading-[1.05] font-normal tracking-[0.01em] break-words">{game.name}</h1>
        <p className="text-host-body">
          {formatLongDate(game.scheduled_date)}
          {isPastDate(game.scheduled_date, today) && <span className="ml-2 text-sm text-bright-amber">(past date)</span>}
        </p>
        <p className="text-text-soft">{describeFormat(game.round_count, game.final_round_enabled)}</p>
      </header>

      <LaunchButton gameId={game.id} gameName={game.name} />

      <p className="rounded-[12px] px-4 py-3 text-sm text-text-soft shadow-[inset_0_0_0_2px_var(--french-blue)]">
        This is a preview of your board. Answers are shown here for you only.{" "}
        <Link href={`/games/${game.id}/edit`} className="underline hover:text-bright-amber">
          Open the board editor
        </Link>
      </p>

      {rounds.map((round) => (
        <RoundBoard key={round.round} round={round} />
      ))}
      {finalRound && <FinalRoundCard finalRound={finalRound} />}
    </GameShell>
  );
}

export default function GamePage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <Suspense
      fallback={
        <GameShell>
          <p className="text-text-soft">Loading…</p>
        </GameShell>
      }
    >
      <GameDetails params={props.params} />
    </Suspense>
  );
}

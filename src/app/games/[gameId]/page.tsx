import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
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
      <h2 id={`round-${round.round}`} className="text-2xl font-bold">
        Round {round.round}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {round.categories.map((category) => (
          <article key={category.position} className="rounded-2xl border border-muted/30 bg-white/5 p-4">
            <h3 className="mb-3 text-lg font-semibold break-words text-accent">{category.title}</h3>
            <ol className="space-y-3">
              {category.clues.map((clue) => (
                <li key={clue.row} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{formatValue(clue.value)}</span>
                    {clue.is_double_eureka && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-background">
                        Double Eureka!
                      </span>
                    )}
                  </div>
                  <p className="text-sm break-words">{clue.clue_text}</p>
                  <p className="text-sm break-words text-muted">
                    Answer: <span className="font-medium text-foreground">{clue.answer}</span>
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
      <h2 id="final-round" className="text-2xl font-bold">
        Final Round
      </h2>
      <article className="space-y-2 rounded-2xl border border-muted/30 bg-white/5 p-4">
        <h3 className="text-lg font-semibold break-words text-accent">{finalRound.category}</h3>
        <p className="break-words">{finalRound.clue_text}</p>
        <p className="break-words text-muted">
          Answer: <span className="font-medium text-foreground">{finalRound.answer}</span>
        </p>
      </article>
    </section>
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
      <p role="alert" className="text-accent">
        This game couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }
  // notFound() and redirect() throw, so they stay outside the try/catch.
  if (!result) notFound();
  const { game, rounds, finalRound } = result;

  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <header className="space-y-2">
        <h1 className="text-3xl font-bold break-words">{game.name}</h1>
        <p className="text-lg">
          {formatLongDate(game.scheduled_date)}
          {isPastDate(game.scheduled_date, today) && <span className="ml-2 text-sm text-accent">(past date)</span>}
        </p>
        <p className="text-muted">{describeFormat(game.round_count, game.final_round_enabled)}</p>
      </header>

      <LaunchButton gameId={game.id} gameName={game.name} />

      <p className="rounded-xl border border-dashed border-muted/40 px-4 py-3 text-sm text-muted">
        This is a preview of your board. Answers are shown here for you only.{" "}
        <Link href={`/games/${game.id}/edit`} className="underline hover:text-accent">
          Open the board editor
        </Link>
      </p>

      {rounds.map((round) => (
        <RoundBoard key={round.round} round={round} />
      ))}
      {finalRound && <FinalRoundCard finalRound={finalRound} />}
    </>
  );
}

export default function GamePage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <Link href="/games" className="text-sm text-muted hover:text-accent">
        ← My Games
      </Link>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <GameDetails params={props.params} />
      </Suspense>
    </main>
  );
}

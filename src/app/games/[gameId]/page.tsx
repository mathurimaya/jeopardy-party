import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { getGame, isPastDate } from "@/lib/games/get-game";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: pageTitle("Game") };

/** "2026-12-28" -> "Monday, December 28, 2026" (the date as stored, no time zone shift). */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

async function GameDetails({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  const game = await getGame(await createClient(), gameId);
  if (!game) notFound();

  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold break-words">{game.name}</h1>
      <p className="text-lg">
        {formatDate(game.scheduled_date)}
        {isPastDate(game.scheduled_date, today) && <span className="ml-2 text-sm text-accent">(past date)</span>}
      </p>
      <ul className="space-y-1 text-muted">
        <li>{game.round_count === 1 ? "1 round" : "2 rounds"}</li>
        <li>Final Round {game.final_round_enabled ? "on" : "off"}</li>
        <li>Board ready: {game.categoryCount} categories</li>
      </ul>
    </section>
  );
}

export default function GamePage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Link href="/games" className="text-sm text-muted hover:text-accent">
        ← My Games
      </Link>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <GameDetails params={props.params} />
      </Suspense>
    </main>
  );
}

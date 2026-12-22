import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { HostTopBar } from "@/components/host/host-top-bar";
import { MyGamesView } from "@/components/host/my-games-view";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { listGames, type GameListEntry } from "@/lib/games/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: pageTitle("My Games") };

async function MyGames() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  let games: GameListEntry[] | null;
  try {
    games = await listGames(await createClient());
  } catch (error) {
    console.error("[my-games]", error instanceof Error ? error.message : error);
    games = null;
  }
  return <MyGamesView email={host.email ?? null} games={games} signOutAction={signOut} />;
}

export default function MyGamesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 flex-col">
          <HostTopBar />
          <p className="px-6 py-11 text-center text-text-soft">Loading…</p>
        </div>
      }
    >
      <MyGames />
    </Suspense>
  );
}

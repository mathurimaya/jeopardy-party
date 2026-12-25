import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { HostTopBar } from "@/components/host/host-top-bar";
import { LiveEditNotice } from "@/components/host/live-edit-notice";
import { getSignedInHost } from "@/lib/auth/session";
import { loadBoard, type Board } from "@/lib/board/load";
import { pageTitle } from "@/lib/brand";
import { findActiveSession } from "@/lib/game/launch-game";
import { describeFormat, formatLongDate } from "@/lib/games/format";
import { isPastDate } from "@/lib/games/get-game";
import { createClient } from "@/lib/supabase/server";
import { BoardEditor } from "./edit/board-editor";
import { LaunchButton } from "./launch-button";

export const metadata: Metadata = { title: pageTitle("Game") };

// Writing a board with the AI, started from this page, makes up to three slow requests.
export const maxDuration = 300;

/*
 * The host's one page for a game: its header, the editable board and Launch.
 * It shows answers, so it is only for the signed-in owner: never reuse it for
 * the TV display or a player screen.
 */

function GameShell({
  email,
  game,
  children,
}: {
  email?: string | null;
  game?: { id: string; name: string };
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <HostTopBar
        email={email}
        signOutAction={email === undefined ? undefined : signOut}
        crumb={
          <>
            <Link href="/games" className="hover:text-bright-amber">
              My Games
            </Link>
            {game && (
              <>
                {" / "}
                <span className="font-bold text-foreground">{game.name}</span>
              </>
            )}
          </>
        }
      />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}

async function GameDetails({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  let board: Board | null;
  let live = false;
  try {
    // RLS-scoped: another host's game id comes back empty and 404s below.
    board = await loadBoard(gameId);
    if (board) live = (await findActiveSession(await createClient(), gameId)) !== null;
  } catch (error) {
    console.error("[game-page]", error instanceof Error ? error.message : error);
    return (
      <GameShell email={host.email}>
        <p role="alert" className="px-6 py-6 text-bright-amber sm:px-10">
          This game couldn&apos;t be loaded. Please refresh the page.
        </p>
      </GameShell>
    );
  }
  // notFound() and redirect() throw, so they stay outside the try/catch.
  if (!board) notFound();
  const { game } = board;

  if (live) {
    return (
      <GameShell email={host.email} game={game}>
        <LiveEditNotice gameId={game.id} />
      </GameShell>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const subtitle = (
    <>
      {formatLongDate(game.scheduled_date)}
      {isPastDate(game.scheduled_date, today) && <span className="ml-2 text-sm text-bright-amber">(past date)</span>}
      {" · "}
      {describeFormat(game.round_count, game.final_round_enabled)}
    </>
  );

  return (
    <GameShell email={host.email} game={game}>
      <BoardEditor
        board={board}
        header={{
          title: game.name,
          subtitle,
          settings: true,
          launch: (
            <LaunchButton
              gameId={game.id}
              gameName={game.name}
              label="Launch game"
              className="px-[30px] py-[14px] text-[1.5rem]"
            />
          ),
        }}
      />
    </GameShell>
  );
}

export default function GamePage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <Suspense
      fallback={
        <GameShell>
          <p className="px-6 py-6 text-text-soft sm:px-10">Loading…</p>
        </GameShell>
      }
    >
      <GameDetails params={props.params} />
    </Suspense>
  );
}

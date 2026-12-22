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
import { createClient } from "@/lib/supabase/server";
import { BoardEditor } from "./board-editor";

export const metadata: Metadata = { title: pageTitle("Edit board") };

/*
 * The host's board editor. It shows answers, so it is only for the signed-in
 * owner: never reuse it for the TV display or a player screen.
 */

function EditorShell({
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
                <Link href={`/games/${game.id}`} className="font-bold text-foreground hover:text-bright-amber">
                  {game.name}
                </Link>
              </>
            )}
          </>
        }
      />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}

async function EditableBoard({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  let board: Board | null;
  let live = false;
  try {
    board = await loadBoard(gameId);
    // RLS-scoped client: another host's session is never revealed.
    if (board) live = (await findActiveSession(await createClient(), gameId)) !== null;
  } catch (error) {
    console.error("[board-editor]", error instanceof Error ? error.message : error);
    return (
      <EditorShell email={host.email}>
        <p role="alert" className="px-6 py-6 text-bright-amber sm:px-10">
          This board couldn&apos;t be loaded. Please refresh the page.
        </p>
      </EditorShell>
    );
  }
  // notFound() and redirect() throw, so they stay outside the try/catch.
  if (!board) notFound();

  if (live) {
    return (
      <EditorShell email={host.email} game={board.game}>
        <LiveEditNotice gameId={gameId} />
      </EditorShell>
    );
  }

  return (
    <EditorShell email={host.email} game={board.game}>
      <BoardEditor board={board} />
    </EditorShell>
  );
}

export default function EditBoardPage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <Suspense
      fallback={
        <EditorShell>
          <p className="px-6 py-6 text-text-soft sm:px-10">Loading…</p>
        </EditorShell>
      }
    >
      <EditableBoard params={props.params} />
    </Suspense>
  );
}

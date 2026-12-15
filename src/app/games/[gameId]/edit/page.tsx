import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getSignedInHost } from "@/lib/auth/session";
import { loadBoard, type Board } from "@/lib/board/load";
import { pageTitle } from "@/lib/brand";
import { describeFormat } from "@/lib/games/format";
import { BoardEditor } from "./board-editor";

export const metadata: Metadata = { title: pageTitle("Edit board") };

/*
 * The host's board editor. It shows answers, so it is only for the signed-in
 * owner: never reuse it for the TV display or a player screen.
 */

async function EditableBoard({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  let board: Board | null;
  try {
    board = await loadBoard(gameId);
  } catch (error) {
    console.error("[board-editor]", error instanceof Error ? error.message : error);
    return (
      <p role="alert" className="text-accent">
        This board couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }
  // notFound() and redirect() throw, so they stay outside the try/catch.
  if (!board) notFound();
  const { game } = board;

  return (
    <>
      <header className="space-y-2">
        <Link href={`/games/${game.id}`} className="text-sm text-muted hover:text-accent">
          ← Game preview
        </Link>
        <h1 className="text-3xl font-bold break-words">{game.name}</h1>
        <p className="text-muted">{describeFormat(game.round_count, game.final_round_enabled)}</p>
      </header>

      <BoardEditor board={board} />
    </>
  );
}

export default function EditBoardPage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <Link href="/games" className="text-sm text-muted hover:text-accent">
        ← My Games
      </Link>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <EditableBoard params={props.params} />
      </Suspense>
    </main>
  );
}

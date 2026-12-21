import Link from "next/link";
import { HostTopBar } from "@/components/host/host-top-bar";
import { NewGameForm } from "@/app/games/new/new-game-form";

/** The New game page from plain props. The server page and the dev preview share it. */
export function NewGameView({
  email,
  requestId,
  signOutAction,
}: {
  email: string | null;
  requestId: string;
  signOutAction?: () => Promise<void>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <HostTopBar
        email={email}
        signOutAction={signOutAction}
        crumb={
          <Link href="/games" className="hover:text-bright-amber">
            ← My Games
          </Link>
        }
      />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-11">
        <header className="space-y-3">
          <h1 className="font-display text-host-title leading-none font-normal tracking-[0.01em]">New game</h1>
          <p className="text-text-soft">The board is filled in for you from the starter clues.</p>
        </header>
        <div className="rounded-card bg-blue-card p-7 shadow-[inset_0_0_0_3px_var(--french-blue)]">
          <NewGameForm requestId={requestId} />
        </div>
      </main>
    </div>
  );
}

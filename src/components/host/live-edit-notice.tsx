import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

/**
 * Shown instead of the board editor while a game has an unended session.
 * The gate is UI-level only: an ended game can be edited again straight away.
 */
export function LiveEditNotice({ gameId }: { gameId: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-6 py-11">
      <section
        aria-label="Game is live"
        className="flex flex-col items-start gap-5 rounded-card bg-blue-card p-7 shadow-[inset_0_0_0_3px_var(--french-blue)]"
      >
        <p role="status" className="text-[1.25rem]">
          This game is live. End the game to edit it.
        </p>
        <Link href={`/games/${gameId}/control`} className={buttonClass("secondary", "sm")}>
          Go to the control panel
        </Link>
      </section>
    </div>
  );
}

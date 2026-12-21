import { standings } from "@/lib/game/rules";
import { Scoreboard } from "./scoreboard";

/** "Winner: Ada", "Co-winners: Ada and Bo" or "Co-winners: Ada, Bo and Cy"; "" with no players. */
export function winnerLine(players: readonly { id: string; name: string; score: number }[]): string {
  const names = standings(players)
    .filter((entry) => entry.winner)
    .map((entry) => entry.name);
  if (names.length === 0) return "";
  if (names.length === 1) return `Winner: ${names[0]}`;
  return `Co-winners: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The TV once the game is over: who won, then the final standings. */
export function WinnerScreen({ players }: { players: readonly { id: string; name: string; score: number }[] }) {
  const line = winnerLine(players);
  return (
    <div className="flex w-full flex-col items-center gap-[3vh]">
      <div className="flex w-full flex-col items-center gap-[1vh] rounded-card-tv bg-celebration px-[3vw] py-[3vh]">
        <h1 className="text-[2.5vw] text-white">Game over</h1>
        {line && (
          <p className="number-shadow max-w-[90vw] text-center font-display text-[5vw] leading-tight text-bright-amber [overflow-wrap:anywhere]">
            {line}
          </p>
        )}
      </div>
      <Scoreboard players={players} size="tv" />
    </div>
  );
}

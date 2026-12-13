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
      <h1 className="text-[min(3vw,5vh)] font-bold text-muted uppercase">Game over</h1>
      {line && (
        <p className="max-w-[90vw] text-center text-[min(5vw,9vh)] leading-tight font-bold text-accent [overflow-wrap:anywhere]">
          {line}
        </p>
      )}
      <Scoreboard players={players} size="tv" />
    </div>
  );
}

import { formatValue } from "@/lib/games/format";
import { standings } from "@/lib/game/rules";

const SIZES = {
  normal: {
    list: "gap-2",
    row: "rounded-xl px-4 py-2 text-lg",
  },
  // Sized from the screen width, for reading across a room on a 16:9 TV.
  tv: {
    list: "gap-x-[1.5vw] gap-y-[1.2vh]",
    row: "rounded-2xl px-[1.5vw] py-[1.2vh] text-[clamp(1.25rem,2.5vw,3.5rem)]",
  },
};

/** Every player, highest score first. Tied players share a place number. */
export function Scoreboard({
  players,
  size = "normal",
}: {
  players: readonly { id: string; name: string; score: number }[];
  size?: keyof typeof SIZES;
}) {
  const styles = SIZES[size];
  const table = standings(players);
  if (table.length === 0) return <p className="text-muted">No players yet.</p>;

  // More than five players fill two columns, read down then across, to fit a TV.
  const columns = table.length > 5 ? 2 : 1;
  return (
    <ol
      className={`grid w-full grid-flow-col ${columns === 2 ? "grid-cols-2" : "max-w-[70vw] grid-cols-1"} ${styles.list}`}
      style={{ gridTemplateRows: `repeat(${Math.ceil(table.length / columns)}, auto)` }}
    >
      {table.map((entry) => (
        <li
          key={entry.playerId}
          className={`${styles.row} flex min-w-0 items-center gap-[1vw] border border-muted/30 bg-white/5 font-bold`}
        >
          <span className="text-muted">{entry.place}</span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.name}</span>
          <span className="font-mono whitespace-nowrap text-accent">{formatValue(entry.score)}</span>
        </li>
      ))}
    </ol>
  );
}

import { formatValue } from "@/lib/games/format";
import { standings } from "@/lib/game/rules";

const SIZES = {
  normal: {
    list: "gap-2",
    row: "rounded-xl px-4 py-2 text-lg font-bold border border-muted/30 bg-white/5",
    score: "font-mono text-accent",
    leader: "",
  },
  // Sized from the screen width, for reading across a room on a 16:9 TV.
  // Blue-card rows; names in Anton SC, scores in Golden Orange; the leader gets an amber outline.
  tv: {
    list: "gap-x-[1.5vw] gap-y-[1.2vh]",
    row: "rounded-tile bg-blue-card font-display tracking-[0.02em] px-[1.5vw] py-[1.2vh]",
    score: "number-shadow text-golden-orange",
    leader: "outline-solid outline-[0.25vw] outline-bright-amber",
  },
};

/** Text size for the tv list: shrinks as more players join so 25 fit. */
function tvText(count: number) {
  return count <= 10 ? "text-[2.5vw]" : "text-[1.9vw]";
}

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
  // From 17 players on the tv uses three, so 25 fit without scrolling.
  const columns = table.length > 16 && size === "tv" ? 3 : table.length > 5 ? 2 : 1;
  const sizeClass = size === "tv" ? tvText(table.length) : "";
  return (
    <ol
      className={`grid w-full grid-flow-col ${columns === 3 ? "grid-cols-3" : columns === 2 ? "grid-cols-2" : "max-w-[70vw] grid-cols-1"} ${styles.list} ${sizeClass}`}
      style={{ gridTemplateRows: `repeat(${Math.ceil(table.length / columns)}, auto)` }}
    >
      {table.map((entry) => (
        <li
          key={entry.playerId}
          className={`${styles.row} flex min-w-0 items-center gap-[1vw] ${entry.place === 1 ? styles.leader : ""}`}
        >
          <span className="text-muted">{entry.place}</span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.name}</span>
          <span className={`${styles.score} whitespace-nowrap`}>{formatValue(entry.score)}</span>
        </li>
      ))}
    </ol>
  );
}

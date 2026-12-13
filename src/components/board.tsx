import { formatValue } from "@/lib/games/format";
import type { PublicCategory } from "@/lib/game/projection";

const SIZES = {
  normal: {
    grid: "grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-6",
    title: "min-h-12 text-sm font-semibold",
    cell: "rounded-lg py-3 text-lg",
  },
  // Sized from the screen width, for reading across a room on a 16:9 TV.
  tv: {
    grid: "grid w-full grid-cols-6 gap-x-[0.8vw] gap-y-[0.8vw]",
    title: "min-h-[12vh] text-[clamp(0.875rem,1.6vw,2.5rem)] leading-tight font-bold uppercase",
    cell: "flex min-h-[11vh] items-center justify-center rounded-xl text-[clamp(1.25rem,3.5vw,5rem)]",
  },
};

/**
 * One round's board. Takes the public projection, so it never holds an answer
 * and can be used on the TV. Pass onSelect to make the cells a picker. Played
 * cells are left blank.
 */
export function Board({
  categories,
  onSelect,
  disabled = false,
  size = "normal",
}: {
  categories: readonly PublicCategory[];
  onSelect?: (clueId: string) => void;
  disabled?: boolean;
  size?: keyof typeof SIZES;
}) {
  const styles = SIZES[size];
  return (
    <div className={styles.grid}>
      {categories.map((category) => (
        // A subgrid of 6 rows (title and 5 values) keeps the rows level when one title wraps.
        <div key={category.id} className="row-span-6 grid min-w-0 grid-rows-subgrid gap-y-[inherit]">
          <h3 className={`${styles.title} flex min-w-0 items-center justify-center text-center [overflow-wrap:anywhere]`}>
            {category.title}
          </h3>
          {category.cells.map((cell) => {
            const label = formatValue(cell.value);
            const className = `${styles.cell} border border-muted/30 bg-white/5 text-center font-bold text-accent`;
            // A space keeps a played cell the same height as the others.
            const content = cell.played ? <span aria-hidden="true">{" "}</span> : label;
            return onSelect ? (
              <button
                key={cell.clueId}
                type="button"
                onClick={() => onSelect(cell.clueId)}
                disabled={disabled || cell.played}
                aria-label={`${category.title} for ${label}${cell.played ? ", played" : ""}`}
                className={`${className} enabled:hover:border-accent disabled:opacity-30`}
              >
                {content}
              </button>
            ) : (
              <div key={cell.clueId} data-clue-id={cell.clueId} className={className}>
                {content}
                {cell.played && <span className="sr-only">{`${label} played`}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

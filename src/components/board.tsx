import { formatValue } from "@/lib/games/format";
import type { PublicCategory } from "@/lib/game/projection";

const SIZES = {
  normal: {
    grid: "grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-6",
    title:
      "min-h-12 rounded-tile-editor bg-cayenne-red px-2 py-1 font-display text-base leading-[1.05] font-normal tracking-[0.02em] text-white",
    cell: "rounded-tile-editor py-3 font-display text-host-value font-normal",
  },
  // Sized from the screen width, for reading across a room on a 16:9 TV.
  tv: {
    // Fills the space it is given: the title row is a little taller than the value rows (game-board.png).
    grid: "grid h-full min-h-0 w-full flex-1 grid-cols-6 grid-rows-[1.15fr_repeat(5,1fr)] gap-x-[0.625vw] gap-y-[0.625vw]",
    title:
      "rounded-tile bg-cayenne-red px-[0.83vw] py-[0.52vw] font-display text-tv-category leading-[1.05] font-normal tracking-[0.02em] text-white",
    cell: "flex items-center justify-center rounded-tile text-tv-value font-normal",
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
            // The TV shows bare numbers ("1000"), as in game-board.png; host screens keep "$1,000".
            const shown = size === "tv" ? String(cell.value) : label;
            // Flat tiles, no gradients: ready = Cobalt with a Golden Orange value; played = Regal Navy with a French Blue outline.
            const surface = cell.played
              ? "bg-regal-navy shadow-[inset_0_0_0_3px_var(--color-french-blue)]"
              : "bg-cobalt-blue text-golden-orange number-shadow";
            const className = `${styles.cell} ${surface} text-center font-display`;
            // A space keeps a played cell the same height as the others.
            const content = cell.played ? <span aria-hidden="true">{" "}</span> : shown;
            return onSelect ? (
              <button
                key={cell.clueId}
                type="button"
                onClick={() => onSelect(cell.clueId)}
                disabled={disabled || cell.played}
                aria-label={`${category.title} for ${label}${cell.played ? ", played" : ""}`}
                className={`${className} ${cell.played ? "" : "enabled:hover:shadow-[inset_0_0_0_6px_var(--color-bright-amber)] disabled:opacity-30"}`}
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

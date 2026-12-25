/** What the side panel is showing: a category, a clue, Settings, or nothing. */
export type Selection = { kind: "category" | "clue" | "settings"; id: string } | null;

/**
 * What pressing a board cell does. Pressing the cell whose panel is already
 * open closes the panel; any other cell opens (or switches to) its own.
 */
export function cellPress(current: Selection, pressed: NonNullable<Selection>): "close" | "open" {
  return current?.kind === pressed.kind && current.id === pressed.id ? "close" : "open";
}

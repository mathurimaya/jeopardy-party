/**
 * What undo and redo do for each kind of board edit: put the earlier or later
 * values back through the same saves the editor already uses, and say whether
 * that worked. A `false` leaves the history step where it was (see
 * src/lib/board/history.ts), so a failed save can be tried again.
 *
 * Plain functions with their dependencies passed in, so they run without React.
 */
import type { AutosaveStore, Draft, Save, SaveOutcome } from "@/lib/board/autosave";
import type { HistoryStep } from "@/lib/board/history";
import { saveCategoryDraft, type CategoryText } from "./category-panel";

type Store = Pick<AutosaveStore, "whenIdle" | "edit" | "flush" | "view">;

/**
 * Typed fields (a clue, the Final Round): waits for saves already under way,
 * sets each field in the auto-save store, and saves now. A failure stays in
 * the store, so the editor's save status shows it with "Try again".
 */
export async function applyFields(deps: {
  store: Store;
  key: string;
  /** What the page currently says, as the store's baseline if it has no record. */
  server: Draft;
  save: Save;
  values: Draft;
}): Promise<boolean> {
  const { store, key, server, save, values } = deps;
  await store.whenIdle();
  for (const [field, value] of Object.entries(values)) store.edit(key, server, save, field, value);
  store.flush(key);
  await store.whenIdle();
  return store.view(key).status !== "error";
}

/** A whole column, as one save of all six fields. `onFail` gets the message to show. */
export async function applyCategory(deps: {
  text: CategoryText;
  whenIdle: () => Promise<void>;
  save: Save;
  onSaved: () => void;
  onFail: (message: string) => void;
}): Promise<boolean> {
  const outcome = await saveCategoryDraft({
    draft: deps.text,
    whenIdle: deps.whenIdle,
    save: deps.save,
    onSaved: deps.onSaved,
  });
  if (!outcome.ok) deps.onFail(outcome.message);
  return outcome.ok;
}

/**
 * Marks or unmarks a cell. Marking can be refused when the round already has
 * all its Double Eureka! cells; the server's limit message is passed on.
 */
export async function applyDoubleEureka(deps: {
  save: Save;
  on: boolean;
  onFail: (message: string) => void;
}): Promise<boolean> {
  let outcome: SaveOutcome;
  try {
    outcome = await deps.save({ on: String(deps.on) });
  } catch {
    outcome = { ok: false, message: "Couldn't reach the server. Check your connection, then try again." };
  }
  if (!outcome.ok) deps.onFail(outcome.message);
  return outcome.ok;
}

/**
 * The undo step for one press of a cell's switch. When turning it on moved the
 * mark from `movedFrom`, undoing marks that cell again, which moves it back
 * (turning this one off would leave the round with none).
 */
export function doubleEurekaStep({
  clueId,
  on,
  movedFrom,
  put,
}: {
  clueId: string;
  on: boolean;
  movedFrom?: string;
  put: (clueId: string, on: boolean) => boolean | Promise<boolean>;
}): HistoryStep<boolean> | HistoryStep<string> {
  const step = { key: `eureka:${clueId}`, coalesce: false };
  if (on && movedFrom) {
    return { ...step, before: movedFrom, after: clueId, apply: (holder: string) => put(holder, true) };
  }
  return { ...step, before: !on, after: on, apply: (value: boolean) => put(clueId, value) };
}

/**
 * How the category panel saves: typed fields go through the auto-save store one
 * record at a time, and a whole-column change (AI fill, Start from blank) is one
 * atomic save. Plain functions, so they run without React.
 */
import { UNREACHABLE_MESSAGE, type AutosaveStore, type Draft, type Save, type SaveOutcome, type SaveView } from "@/lib/board/autosave";
import { buildFields, saveCategoryDraft, type CategoryText } from "./category-panel";

/** One keystroke: kept and saved after a pause, and handed to `record` for undo. */
export function typeField(deps: {
  store: Pick<AutosaveStore, "values" | "edit">;
  key: string;
  /** What the page currently says, as the store's baseline if it has no record. */
  server: Draft;
  save: Save;
  field: string;
  value: string;
  record: (key: string, before: Draft, after: Draft) => void;
}): void {
  const { store, key, server, save, field, value, record } = deps;
  const before = store.values(key, server)[field];
  store.edit(key, server, save, field, value);
  record(`${key}:${field}`, { [field]: before }, { [field]: value });
}

/** Closing or swapping the panel: typed text is saved first, without waiting for typing to pause. */
export function flushThen(store: Pick<AutosaveStore, "flushAll">, change: () => void): void {
  store.flushAll();
  change();
}

/** One status for a column's records: a failure outranks a save under way. */
export function combinedView(views: SaveView[]): SaveView {
  return (
    views.find((view) => view.status === "error") ??
    views.find((view) => view.status === "saving") ??
    views.find((view) => view.status === "saved") ?? { status: "idle", error: null }
  );
}

/**
 * Saves a whole column over what is there. `record` adds the undo step, and runs
 * only when the save worked. Never rejects.
 */
export async function replaceColumn(deps: {
  before: CategoryText;
  next: CategoryText;
  whenIdle: () => Promise<void>;
  save: Save;
  onSaved: () => void;
  record?: (before: CategoryText, after: CategoryText) => void;
}): Promise<SaveOutcome> {
  const { before, next, whenIdle, save, onSaved, record } = deps;
  if (JSON.stringify(buildFields(before)) === JSON.stringify(buildFields(next))) return { ok: true };
  let outcome: SaveOutcome;
  try {
    outcome = await saveCategoryDraft({ draft: next, whenIdle, save, onSaved });
  } catch {
    return { ok: false, message: UNREACHABLE_MESSAGE };
  }
  if (outcome.ok) record?.(before, next);
  return outcome;
}

/**
 * Accepting an AI clue: the clue and answer change together as one undo step,
 * and are saved like typed text, so an older auto-save can't overtake them.
 */
export function acceptClueText(deps: {
  store: Pick<AutosaveStore, "values" | "edit" | "flush">;
  key: string;
  /** What the page currently says, as the store's baseline if it has no record. */
  server: Draft;
  save: Save;
  chosen: { clueText: string; answer: string };
  record: (key: string, before: Draft, after: Draft) => void;
}): void {
  const { store, key, server, save, chosen, record } = deps;
  const after = { clueText: chosen.clueText, answer: chosen.answer };
  record(`${key}:accept`, store.values(key, server), after);
  store.edit(key, server, save, "clueText", after.clueText);
  store.edit(key, server, save, "answer", after.answer);
  store.flush(key);
}

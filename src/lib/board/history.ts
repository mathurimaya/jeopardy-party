/**
 * Undo and redo for the board editor: a list of steps, each knowing the value
 * before and after one edit and how to put either one back.
 *
 * Pure client logic, with no React or server imports. `subscribe` and
 * `getVersion` have the same shape as the auto-save store's, so a component can
 * read it with useSyncExternalStore.
 *
 * Typing in one field coalesces: a step pushed with the same key as the one
 * before it, within COALESCE_WINDOW_MS, becomes one step. It keeps the first
 * `before` and takes the newest `after` and `apply`.
 *
 * `apply` may be async, for steps that put a value back through a save. Then
 * `undo` and `redo` return a promise: the step moves only once `apply`
 * resolves to anything but `false`. If it resolves `false` or rejects, the step
 * stays where it was, so the host can try again. While one is running, a second
 * `undo` or `redo` does nothing (`busy()` says so).
 *
 * A save of a whole category (replaceCategoryAction) is one step whose before
 * and after are the full category drafts. Push it with `coalesce: false` so
 * it never merges with the typing around it.
 */

export const HISTORY_LIMIT = 100;
export const COALESCE_WINDOW_MS = 1000;

export type HistoryStep<T = unknown> = {
  /** What was edited, such as "clue:abc:question". Equal keys can coalesce. */
  key: string;
  before: T;
  after: T;
  /**
   * Puts a value back: called with `before` on undo and `after` on redo.
   * Return a promise for an async one; resolving `false` (or rejecting) means
   * it did not work and the step stays put.
   */
  apply: (value: T) => void | boolean | Promise<boolean | void>;
  /** Set to false to keep this step from merging with its neighbours. */
  coalesce?: boolean;
};

type Stored = HistoryStep<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export type HistoryOptions = {
  limit?: number;
  coalesceWindowMs?: number;
  /** The clock, so tests don't wait. */
  now?: () => number;
};

export function createHistory({
  limit = HISTORY_LIMIT,
  coalesceWindowMs = COALESCE_WINDOW_MS,
  now = Date.now,
}: HistoryOptions = {}) {
  let undoStack: Stored[] = [];
  let redoStack: Stored[] = [];
  /** When the newest step was pushed, or null when nothing may merge into it. */
  let lastPushAt: number | null = null;
  let version = 0;
  let working = false;
  /** Counts pushes, so a step that finishes after a newer edit can tell. */
  let pushes = 0;
  const listeners = new Set<() => void>();

  function emit() {
    version += 1;
    for (const listener of listeners) listener();
  }

  /**
   * Applies one step. `settle` takes it off its stack and returns the stack it
   * goes onto. A sync `apply` that throws leaves the step where it was.
   */
  function run(step: Stored, value: unknown, settle: () => Stored[]): boolean | Promise<boolean> {
    const result = step.apply(value);
    if (result instanceof Promise) {
      working = true;
      emit();
      const startedAt = pushes;
      return result.then(
        (ok) => {
          working = false;
          if (ok === false) {
            emit();
            return false;
          }
          lastPushAt = null;
          // An edit made meanwhile has cleared what to redo, so the step is dropped, not moved.
          const target = settle();
          if (pushes === startedAt) target.push(step);
          emit();
          return true;
        },
        () => {
          working = false;
          emit();
          return false;
        },
      );
    }
    if (result === false) return false;
    settle().push(step);
    lastPushAt = null;
    emit();
    return true;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getVersion: () => version,

    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    /** The key of the step undo would put back, or null. Lets a button name it. */
    undoKey: () => undoStack[undoStack.length - 1]?.key ?? null,
    /** The key of the step redo would put back, or null. */
    redoKey: () => redoStack[redoStack.length - 1]?.key ?? null,
    size: () => undoStack.length,

    /** Records an edit that has already happened. Clears anything to redo. */
    push<T>(step: HistoryStep<T>) {
      const at = now();
      const top = undoStack[undoStack.length - 1];
      const merges =
        top !== undefined &&
        lastPushAt !== null &&
        step.coalesce !== false &&
        top.coalesce !== false &&
        top.key === step.key &&
        at - lastPushAt <= coalesceWindowMs;

      if (merges) {
        undoStack[undoStack.length - 1] = { ...step, before: top.before };
      } else {
        undoStack.push(step);
        if (undoStack.length > limit) undoStack = undoStack.slice(undoStack.length - limit);
      }
      redoStack = [];
      pushes += 1;
      lastPushAt = at;
      emit();
    },

    /** True while an async undo or redo is running. */
    busy: () => working,

    /** Puts back the newest step's `before`. Does nothing with nothing to undo. */
    undo(): boolean | Promise<boolean> {
      const step = undoStack[undoStack.length - 1];
      if (!step || working) return false;
      return run(step, step.before, () => {
        undoStack = undoStack.filter((s) => s !== step);
        return redoStack;
      });
    },

    /** Puts back the newest undone step's `after`. */
    redo(): boolean | Promise<boolean> {
      const step = redoStack[redoStack.length - 1];
      if (!step || working) return false;
      return run(step, step.after, () => {
        redoStack = redoStack.filter((s) => s !== step);
        return undoStack;
      });
    },

    /** Forgets everything, such as when the board is replaced from elsewhere. */
    clear() {
      if (undoStack.length === 0 && redoStack.length === 0) return;
      undoStack = [];
      redoStack = [];
      lastPushAt = null;
      emit();
    },
  };
}

export type History = ReturnType<typeof createHistory>;

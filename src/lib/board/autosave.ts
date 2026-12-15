/**
 * Auto-save for the board editor: one record per thing being edited (a
 * category title, a clue, the Final Round), each holding the host's text until
 * the server has it.
 *
 * A record never has two saves in flight. Text typed while one is running is
 * sent after it, so an older save can't land on top of a newer one, and an
 * older answer can't say "Saved" for text that isn't.
 */
import type { BoardEditState } from "@/app/games/[gameId]/edit/actions";

export const AUTOSAVE_DELAY_MS = 800;

/** Shown when the save never got an answer, such as with no connection. */
export const UNREACHABLE_MESSAGE = "Couldn't reach the server. Check your connection, then try again.";

/** A record's text fields, by the form field names the actions read. */
export type Draft = Readonly<Record<string, string>>;
export type SaveOutcome = { ok: true } | { ok: false; message: string };
export type Save = (values: Draft) => Promise<SaveOutcome>;
export type SaveStatus = "idle" | "saving" | "saved" | "error";
export type SaveView = { status: SaveStatus; error: string | null };

/** Sends every field of a record to one of the editor's Server Actions. */
export function saveWith(
  action: (previous: BoardEditState, formData: FormData) => Promise<BoardEditState>,
  idField: string,
  id: string,
): Save {
  return async (values) => {
    const form = new FormData();
    form.set(idField, id);
    for (const [field, value] of Object.entries(values)) form.set(field, value);
    const state = await action({ status: "idle" }, form);
    if (state.status === "saved") return { ok: true };
    if (state.status === "signed_out") {
      return { ok: false, message: "You've been signed out. Sign in again to save changes." };
    }
    return { ok: false, message: state.status === "error" ? state.message : UNREACHABLE_MESSAGE };
  };
}

type Entry = {
  values: Draft;
  /** What the server has, or null when a failed save leaves that unknown. */
  saved: Draft | null;
  /** The last value the page was given. */
  server: Draft;
  save: Save;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
  /** A save was asked for while one was running. */
  queued: boolean;
  error: string | null;
  hasSaved: boolean;
};

const same = (a: Draft, b: Draft) => Object.keys(a).every((field) => a[field] === b[field]);
/** The server trims and turns CRLF into LF, so only other differences count. */
const sameText = (a: Draft, b: Draft) =>
  Object.keys(a).every((field) => a[field].replace(/\r\n?/g, "\n").trim() === b[field]?.replace(/\r\n?/g, "\n").trim());

const unsaved = (entry: Entry) =>
  entry.timer !== null || entry.inFlight || entry.saved === null || !same(entry.values, entry.saved);

function view(entry: Entry): SaveView {
  if (entry.inFlight || entry.timer !== null) return { status: "saving", error: null };
  if (entry.error !== null) return { status: "error", error: entry.error };
  return { status: entry.hasSaved ? "saved" : "idle", error: null };
}

export function createAutosaveStore(delayMs = AUTOSAVE_DELAY_MS) {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let version = 0;

  function emit() {
    version += 1;
    for (const listener of listeners) listener();
  }

  function cancel(entry: Entry) {
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = null;
  }

  function run(entry: Entry) {
    cancel(entry);
    if (entry.inFlight) {
      entry.queued = true;
      return emit();
    }
    if (entry.saved !== null && same(entry.values, entry.saved)) {
      entry.error = null;
      return emit();
    }

    const sent = entry.values;
    entry.inFlight = true;
    emit();

    const settle = (outcome: SaveOutcome) => {
      entry.inFlight = false;
      entry.saved = outcome.ok ? sent : null;
      entry.error = outcome.ok ? null : outcome.message;
      if (outcome.ok) entry.hasSaved = true;
      // A failure is only retried if the host asked for another save since.
      const again = entry.queued;
      entry.queued = false;
      if (again) run(entry);
      else emit();
    };
    // Also covers a save that throws before returning a promise.
    new Promise<SaveOutcome>((resolve) => resolve(entry.save(sent))).then(settle, () =>
      settle({ ok: false, message: UNREACHABLE_MESSAGE }),
    );
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  const running = () => [...entries.values()].some((entry) => entry.inFlight || entry.timer !== null);

  return {
    subscribe,
    getVersion: () => version,

    /** The text to show: the host's, or the page's if it was never edited. */
    values: <T extends Draft>(key: string, server: T): T => (entries.get(key)?.values as T | undefined) ?? server,

    view: (key: string): SaveView => {
      const entry = entries.get(key);
      return entry ? view(entry) : { status: "idle", error: null };
    },

    /** Takes a keystroke, and saves once typing pauses. */
    edit(key: string, server: Draft, save: Save, field: string, value: string) {
      let entry = entries.get(key);
      if (!entry) {
        entry = {
          values: server,
          saved: server,
          server,
          save,
          timer: null,
          inFlight: false,
          queued: false,
          error: null,
          hasSaved: false,
        };
        entries.set(key, entry);
      }
      const edited = entry;
      cancel(edited);
      edited.values = { ...edited.values, [field]: value };
      edited.timer = setTimeout(() => run(edited), delayMs);
      emit();
    },

    /** Saves now whatever the server doesn't have, including a failed save. */
    flush(key: string) {
      const entry = entries.get(key);
      if (entry && unsaved(entry)) run(entry);
    },

    flushAll() {
      for (const entry of entries.values()) {
        // One already saving picks up anything newer through its own timer.
        if (unsaved(entry) && !(entry.inFlight && entry.timer === null)) run(entry);
      }
    },

    /**
     * Gives the store what the page now says. A record with nothing unsaved
     * takes a value that was changed from elsewhere.
     */
    sync(key: string, server: Draft) {
      const entry = entries.get(key);
      if (!entry || same(server, entry.server)) return;
      entry.server = server;
      if (unsaved(entry) || sameText(entry.values, server)) return;
      entry.values = entry.saved = server;
      entry.hasSaved = false;
      emit();
    },

    hasUnsaved: () => [...entries.values()].some(unsaved),

    /** Resolves when no save is waiting or running, whether or not they worked. */
    whenIdle(): Promise<void> {
      if (!running()) return Promise.resolve();
      return new Promise((resolve) => {
        const stop = subscribe(() => {
          if (running()) return;
          stop();
          resolve();
        });
      });
    },

    /**
     * Forgets records whose text was replaced some other way, so nothing older
     * is saved over it. They show what the page says again.
     */
    discard(keys: readonly string[]) {
      for (const key of keys) {
        const entry = entries.get(key);
        if (!entry) continue;
        cancel(entry);
        entry.queued = false;
        entries.delete(key);
      }
      emit();
    },

    /** One status for the whole board: a failure outranks a save in progress. */
    summary(): SaveView {
      const views = [...entries.values()].map(view);
      return (
        views.find((v) => v.status === "error") ??
        views.find((v) => v.status === "saving") ??
        views.find((v) => v.status === "saved") ?? { status: "idle", error: null }
      );
    },
  };
}

export type AutosaveStore = ReturnType<typeof createAutosaveStore>;

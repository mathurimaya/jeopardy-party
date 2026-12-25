import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaveStore, UNREACHABLE_MESSAGE, type Draft, type SaveOutcome } from "@/lib/board/autosave";
import { createHistory } from "@/lib/board/history";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));

const { acceptText, combinedView, flushThen, replaceColumn, typeField } = await import("@/app/games/[gameId]/edit/category-edits");
const { blankDraft, buildFields } = await import("@/app/games/[gameId]/edit/category-panel");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const server = { title: "Films" };
const ok = async (): Promise<SaveOutcome> => ({ ok: true });

function setup(save = vi.fn<(values: Draft) => Promise<SaveOutcome>>(ok)) {
  const store = createAutosaveStore(500);
  const history = createHistory();
  const type = (value: string) =>
    typeField({
      store,
      key: "category:1",
      server,
      save,
      field: "title",
      value,
      record: (key, before, after) =>
        history.push<Draft>({
          key,
          before,
          after,
          apply: (values) => {
            store.edit("category:1", server, save, "title", values.title);
          },
        }),
    });
  return { store, history, save, type };
}

describe("typing in a category field", () => {
  it("schedules one save for when typing pauses", async () => {
    const { save, type } = setup();
    type("Film");
    type("Movie");
    await vi.advanceTimersByTimeAsync(499);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledExactlyOnceWith({ title: "Movie" });
  });

  it("is one undo step for a typed run", () => {
    const { store, history, type } = setup();
    type("M");
    type("Mo");
    type("Mov");
    expect(history.size()).toBe(1);
    history.undo();
    expect(store.values("category:1", server).title).toBe("Films");
  });

  it("is saved at once when the panel closes", () => {
    const { store, save, type } = setup();
    type("Movies");
    const close = vi.fn();
    flushThen(store, close);
    expect(close).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledExactlyOnceWith({ title: "Movies" });
  });

  it("sends an emptied field too", () => {
    const { store, save, type } = setup();
    type("");
    store.flushAll();
    expect(save).toHaveBeenCalledWith({ title: "" });
  });

  it("keeps the text when offline and saves it on retry", async () => {
    const save = vi.fn<(values: Draft) => Promise<SaveOutcome>>(ok);
    save.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { store, type } = setup(save);
    type("Movies");
    await vi.advanceTimersByTimeAsync(500);
    expect(store.view("category:1")).toEqual({ status: "error", error: UNREACHABLE_MESSAGE });
    expect(store.values("category:1", server).title).toBe("Movies");
    store.flush("category:1");
    await vi.advanceTimersByTimeAsync(0);
    expect(store.view("category:1").status).toBe("saved");
    expect(save).toHaveBeenLastCalledWith({ title: "Movies" });
  });

  it("is not overwritten by another tab's save while unsaved", () => {
    const { store, type } = setup();
    type("Mine");
    store.sync("category:1", { title: "Theirs" });
    expect(store.values("category:1", server).title).toBe("Mine");
  });
});

describe("combinedView", () => {
  it("puts an error before saving, and saving before saved", () => {
    const saved = { status: "saved", error: null } as const;
    const saving = { status: "saving", error: null } as const;
    const failed = { status: "error", error: "x" } as const;
    expect(combinedView([saved, saving, failed])).toBe(failed);
    expect(combinedView([saved, saving])).toBe(saving);
    expect(combinedView([saved])).toBe(saved);
    expect(combinedView([]).status).toBe("idle");
  });
});

describe("replaceColumn", () => {
  const before = { title: "Films", clues: Array.from({ length: 5 }, () => ({ clueText: "c", answer: "a" })) };
  const run = (save: (values: Draft) => Promise<SaveOutcome>, next = blankDraft(5)) => {
    const record = vi.fn();
    const onSaved = vi.fn();
    const outcome = replaceColumn({ before, next, whenIdle: async () => {}, save, onSaved, record });
    return { outcome, record, onSaved };
  };

  it("saves the whole column once and adds one undo step", async () => {
    const save = vi.fn(ok);
    const { outcome, record, onSaved } = run(save);
    expect(await outcome).toEqual({ ok: true });
    expect(save).toHaveBeenCalledExactlyOnceWith(buildFields(blankDraft(5)));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledExactlyOnceWith(before, blankDraft(5));
  });

  it("adds no step when the save fails or can't be sent", async () => {
    for (const save of [
      async () => ({ ok: false, message: "No." }) as const,
      async (): Promise<SaveOutcome> => {
        throw new TypeError("Failed to fetch");
      },
    ]) {
      const { outcome, record, onSaved } = run(save);
      expect((await outcome).ok).toBe(false);
      expect(record).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
    }
  });

  it("does nothing when the text is unchanged", async () => {
    const save = vi.fn(ok);
    const { outcome, record } = run(save, before);
    await outcome;
    expect(save).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });
});

describe("accepting a new clue", () => {
  it("changes the clue and answer as one undo step, and saves at once", async () => {
    const save = vi.fn<(values: Draft) => Promise<SaveOutcome>>(ok);
    const store = createAutosaveStore(500);
    const history = createHistory();
    const current = { clueText: "Old clue", answer: "Old answer" };
    const push = vi.fn();
    acceptText({
      store,
      key: "clue:1",
      server: current,
      save,
      chosen: { clueText: "New clue", answer: "New answer" },
      record: (key, before, after) => {
        push(key, before, after);
        history.push<Draft>({
          key,
          before,
          after,
          apply: (values) => {
            store.edit("clue:1", current, save, "clueText", values.clueText);
            store.edit("clue:1", current, save, "answer", values.answer);
          },
        });
      },
    });
    expect(push).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenLastCalledWith({ clueText: "New clue", answer: "New answer" });

    await history.undo();
    expect(store.values("clue:1", current)).toEqual(current);
    expect(history.undo()).toBeFalsy();
  });
});

describe("accepting a new Final Round question", () => {
  it("saves all three fields in one save and one undo step, over text still waiting to save", async () => {
    const save = vi.fn<(values: Draft) => Promise<SaveOutcome>>(ok);
    const store = createAutosaveStore(500);
    const history = createHistory();
    const server = { category: "Old", clueText: "Old clue", answer: "Old answer" };
    const next = { category: "New", clueText: "New clue", answer: "New answer" };
    store.edit("final:g", server, save, "answer", "Typed");
    const before = store.values("final:g", server);
    acceptText({
      store,
      key: "final:g",
      server,
      save,
      chosen: next,
      record: (key, from, to) =>
        history.push<Draft>({
          key,
          before: from,
          after: to,
          apply: (values) => {
            for (const [field, value] of Object.entries(values)) store.edit("final:g", server, save, field, value);
          },
        }),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith(next);

    await history.undo();
    expect(store.values("final:g", server)).toEqual(before);
    expect(history.undo()).toBeFalsy();
  });
});

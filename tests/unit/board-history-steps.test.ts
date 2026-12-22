import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
}));

import { createAutosaveStore, type Draft, type SaveOutcome } from "@/lib/board/autosave";
import { createHistory } from "@/lib/board/history";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const server = { clueText: "Old", answer: "A" };

async function steps() {
  return import("@/app/games/[gameId]/edit/history-steps");
}

describe("applyFields", () => {
  it("writes the values back through the save and reports success", async () => {
    const { applyFields } = await steps();
    const store = createAutosaveStore(100);
    const save = vi.fn(async (): Promise<SaveOutcome> => ({ ok: true }));
    const done = applyFields({ store, key: "clue:1", server, save, values: { clueText: "New" } });
    await vi.advanceTimersByTimeAsync(0);
    await expect(done).resolves.toBe(true);
    expect(save).toHaveBeenCalledWith({ clueText: "New", answer: "A" });
    expect(store.values("clue:1", server).clueText).toBe("New");
  });

  it("waits for a save already running before it starts", async () => {
    const { applyFields } = await steps();
    const store = createAutosaveStore(100);
    const releases: ((o: SaveOutcome) => void)[] = [];
    const save = vi.fn((values: Draft) => (void values, new Promise<SaveOutcome>((resolve) => releases.push(resolve))));
    store.edit("clue:1", server, save, "answer", "B");
    store.flush("clue:1");
    expect(save).toHaveBeenCalledTimes(1);
    const done = applyFields({ store, key: "clue:1", server, save, values: { answer: "A" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    releases[0]({ ok: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ clueText: "Old", answer: "A" });
    releases[1]({ ok: true });
    await vi.advanceTimersByTimeAsync(0);
    await expect(done).resolves.toBe(true);
  });

  it("reports a failed save, which a history step turns into 'stays put'", async () => {
    const { applyFields } = await steps();
    const store = createAutosaveStore(100);
    let works = true;
    const save = vi.fn(async (): Promise<SaveOutcome> => (works ? { ok: true } : { ok: false, message: "Nope" }));
    // The host typed "New" earlier and it saved; undo now tries to put "Old" back.
    store.edit("clue:1", server, save, "clueText", "New");
    await vi.advanceTimersByTimeAsync(200);
    works = false;
    const history = createHistory({ now: () => 0 });
    history.push<Draft>({
      key: "clue:1:clueText",
      before: { clueText: "Old" },
      after: { clueText: "New" },
      apply: (values) => applyFields({ store, key: "clue:1", server, save, values }),
    });
    const undone = history.undo();
    await vi.advanceTimersByTimeAsync(0);
    await expect(undone).resolves.toBe(false);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    expect(store.view("clue:1")).toEqual({ status: "error", error: "Nope" });
  });
});

describe("applyCategory", () => {
  const text = { title: "T", clues: Array.from({ length: 5 }, (_, i) => ({ clueText: `c${i}`, answer: `a${i}` })) };

  it("saves all six fields together and clears the column's records on success", async () => {
    const { applyCategory } = await steps();
    const save = vi.fn(async (): Promise<SaveOutcome> => ({ ok: true }));
    const onSaved = vi.fn();
    const onFail = vi.fn();
    await expect(applyCategory({ text, whenIdle: async () => {}, save, onSaved, onFail })).resolves.toBe(true);
    expect(save).toHaveBeenCalledWith({
      title: "T",
      clueText0: "c0", answer0: "a0", clueText1: "c1", answer1: "a1", clueText2: "c2",
      answer2: "a2", clueText3: "c3", answer3: "a3", clueText4: "c4", answer4: "a4",
    });
    expect(onSaved).toHaveBeenCalledOnce();
    expect(onFail).not.toHaveBeenCalled();
  });

  it("shows the error and touches nothing when the save fails", async () => {
    const { applyCategory } = await steps();
    const save = vi.fn(async (): Promise<SaveOutcome> => ({ ok: false, message: "Boom" }));
    const onSaved = vi.fn();
    const onFail = vi.fn();
    await expect(applyCategory({ text, whenIdle: async () => {}, save, onSaved, onFail })).resolves.toBe(false);
    expect(onFail).toHaveBeenCalledWith("Boom");
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("applyDoubleEureka", () => {
  it("passes the on value and succeeds", async () => {
    const { applyDoubleEureka } = await steps();
    const save = vi.fn(async (): Promise<SaveOutcome> => ({ ok: true }));
    await expect(applyDoubleEureka({ save, on: true, onFail: vi.fn() })).resolves.toBe(true);
    expect(save).toHaveBeenCalledWith({ on: "true" });
  });

  it("shows the limit message when the round is full, and the step stays", async () => {
    const { applyDoubleEureka } = await steps();
    const limit = "Round 1 already has 1 Double Eureka! cell.";
    const save = vi.fn(async (): Promise<SaveOutcome> => ({ ok: false, message: limit }));
    const onFail = vi.fn();
    await expect(applyDoubleEureka({ save, on: true, onFail })).resolves.toBe(false);
    expect(onFail).toHaveBeenCalledWith(limit);
  });

  it("treats a save that throws as a failure", async () => {
    const { applyDoubleEureka } = await steps();
    const onFail = vi.fn();
    await expect(
      applyDoubleEureka({ save: () => Promise.reject(new Error("x")), on: false, onFail }),
    ).resolves.toBe(false);
    expect(onFail).toHaveBeenCalledOnce();
  });
});

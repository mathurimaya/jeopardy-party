import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaveStore, saveWith, UNREACHABLE_MESSAGE, type Draft, type SaveOutcome } from "@/lib/board/autosave";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A save whose answers are given by the test, in the order it chooses. */
function deferred() {
  const calls: { values: Draft; ok: () => void; fail: (message: string) => void; drop: () => void }[] = [];
  const save = vi.fn(
    (values: Draft) =>
      new Promise<SaveOutcome>((resolve, reject) => {
        calls.push({
          values,
          ok: () => resolve({ ok: true }),
          fail: (message) => resolve({ ok: false, message }),
          drop: () => reject(new TypeError("Failed to fetch")),
        });
      }),
  );
  return { save, calls };
}

const server = { clueText: "Old", answer: "A" };
const settle = () => vi.advanceTimersByTimeAsync(0);
const pause = () => vi.advanceTimersByTimeAsync(500);

function setup() {
  const store = createAutosaveStore(500);
  const { save, calls } = deferred();
  const type = (value: string, key = "clue:1") => store.edit(key, server, save, "clueText", value);
  return { store, save, calls, type };
}

describe("auto-save", () => {
  it("shows the page's text until the host types", () => {
    const { store } = setup();
    expect(store.values("clue:1", server)).toBe(server);
    expect(store.summary().status).toBe("idle");
    expect(store.hasUnsaved()).toBe(false);
  });

  it("sends one request with every field once typing pauses", async () => {
    const { store, save, calls, type } = setup();
    type("N");
    await vi.advanceTimersByTimeAsync(499);
    type("Ne");
    type("New");
    expect(save).not.toHaveBeenCalled();
    expect(store.view("clue:1").status).toBe("saving");

    // Each keystroke starts the pause again.
    await vi.advanceTimersByTimeAsync(499);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(calls[0].values).toEqual({ clueText: "New", answer: "A" });
    calls[0].ok();
    await settle();
    expect(store.view("clue:1").status).toBe("saved");
    expect(store.hasUnsaved()).toBe(false);
  });

  it("saves at once on blur, and not again when the pause ends", async () => {
    const { store, save, type } = setup();
    type("New");
    store.flush("clue:1");
    expect(save).toHaveBeenCalledTimes(1);
    await pause();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("asks for nothing on blur when nothing changed", async () => {
    const { store, save, type } = setup();
    store.flush("clue:1");
    type("New");
    type("Old");
    await pause();
    expect(save).not.toHaveBeenCalled();
    expect(store.view("clue:1").status).toBe("idle");
  });

  it("waits for the running save, so an older one can't overwrite newer text", async () => {
    const { store, save, calls, type } = setup();
    type("First");
    await pause();
    type("Second");
    await pause();
    store.flush("clue:1");
    expect(save).toHaveBeenCalledTimes(1);

    calls[0].ok();
    await settle();
    // The older answer doesn't claim the newer text is saved.
    expect(store.view("clue:1").status).toBe("saving");
    expect(calls[1].values.clueText).toBe("Second");
    calls[1].ok();
    await settle();
    expect(store.view("clue:1").status).toBe("saved");
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("keeps the text and the error after a failure, until a retry works", async () => {
    const { store, save, calls, type } = setup();
    type("New");
    await pause();
    calls[0].fail("The clue couldn't be saved.");
    await settle();
    expect(store.view("clue:1")).toEqual({ status: "error", error: "The clue couldn't be saved." });
    expect(store.values("clue:1", server).clueText).toBe("New");
    // No retry loop.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(1);

    store.flush("clue:1");
    calls[1].ok();
    await settle();
    expect(store.view("clue:1").status).toBe("saved");
  });

  it("reports a save that never got an answer", async () => {
    const { store, calls, type } = setup();
    type("New");
    await pause();
    calls[0].drop();
    await settle();
    expect(store.view("clue:1").error).toBe(UNREACHABLE_MESSAGE);
    expect(store.hasUnsaved()).toBe(true);
  });

  it("sends the old text again after a failure, as the server may have the newer one", async () => {
    const { calls, type } = setup();
    type("New");
    await pause();
    calls[0].drop();
    await settle();
    type("Old");
    await pause();
    expect(calls[1].values.clueText).toBe("Old");
  });

  it("keeps two clues edited in quick succession apart", async () => {
    const { store, calls, type } = setup();
    type("One", "clue:1");
    type("Two", "clue:2");
    await pause();
    expect(calls.map((call) => call.values.clueText)).toEqual(["One", "Two"]);
    calls[1].fail("No.");
    calls[0].ok();
    await settle();
    expect(store.view("clue:1").status).toBe("saved");
    expect(store.view("clue:2").status).toBe("error");
    expect(store.summary()).toEqual({ status: "error", error: "No." });
  });

  it("flushAll saves everything waiting", () => {
    const { store, save, type } = setup();
    type("One", "clue:1");
    type("Two", "clue:2");
    store.flushAll();
    expect(save).toHaveBeenCalledTimes(2);
    store.flushAll();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("takes a change from elsewhere, but not over unsaved text or the server's trimming", async () => {
    const { store, calls, type } = setup();
    type("New ");
    store.sync("clue:1", { clueText: "Other", answer: "A" });
    expect(store.values("clue:1", server).clueText).toBe("New ");

    await pause();
    calls[0].ok();
    await settle();
    store.sync("clue:1", { clueText: "New", answer: "A" });
    expect(store.values("clue:1", server).clueText).toBe("New ");

    store.sync("clue:1", { clueText: "Replaced", answer: "B" });
    expect(store.values("clue:1", server)).toEqual({ clueText: "Replaced", answer: "B" });
    expect(store.view("clue:1").status).toBe("idle");
  });

  it("tells subscribers about changes until they leave", () => {
    const { store, type } = setup();
    const listener = vi.fn();
    const leave = store.subscribe(listener);
    type("New");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getVersion()).toBe(1);
    leave();
    type("Newer");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("saveWith", () => {
  it("sends the record's id and fields as form data", async () => {
    const action = vi.fn<(previous: unknown, form: FormData) => Promise<{ status: "saved" }>>(async () => ({ status: "saved" }));
    await expect(saveWith(action, "clueId", "c1")(server)).resolves.toEqual({ ok: true });
    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ clueId: "c1", clueText: "Old", answer: "A" });
  });

  it("turns refusals into a message for the host", async () => {
    const signedOut = saveWith(async () => ({ status: "signed_out" }), "clueId", "c1");
    await expect(signedOut(server)).resolves.toMatchObject({ ok: false, message: expect.stringContaining("Sign in") });
    const invalid = saveWith(
      async () => ({ status: "error", reason: "invalid", message: "Too long." }),
      "clueId",
      "c1",
    );
    await expect(invalid(server)).resolves.toEqual({ ok: false, message: "Too long." });
    const nothing = saveWith(async () => ({ status: "idle" }), "clueId", "c1");
    await expect(nothing(server)).resolves.toEqual({ ok: false, message: UNREACHABLE_MESSAGE });
  });
});

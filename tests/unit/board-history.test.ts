import { describe, expect, it, vi } from "vitest";
import { COALESCE_WINDOW_MS, HISTORY_LIMIT, createHistory } from "@/lib/board/history";

function setup(options: Parameters<typeof createHistory>[0] = {}) {
  let time = 0;
  const history = createHistory({ now: () => time, ...options });
  const doc = { value: "" };
  const apply = (v: string) => {
    doc.value = v;
  };
  /** Makes an edit the way the editor would: change the doc, then push. */
  const edit = (key: string, after: string, extra: { coalesce?: boolean } = {}) => {
    const before = doc.value;
    doc.value = after;
    history.push({ key, before, after, apply, ...extra });
  };
  return { history, doc, edit, tick: (ms: number) => (time += ms) };
}

describe("push, undo and redo", () => {
  it("starts with nothing to undo or redo, and both are no-ops", () => {
    const { history, doc } = setup();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(history.undo()).toBe(false);
    expect(history.redo()).toBe(false);
    expect(doc.value).toBe("");
    expect(history.getVersion()).toBe(0);
  });

  it("undo restores the before value and redo restores the after value", () => {
    const { history, doc, edit, tick } = setup();
    edit("a", "one");
    tick(5000);
    edit("b", "two");
    expect(history.undo()).toBe(true);
    expect(doc.value).toBe("one");
    expect(history.canRedo()).toBe(true);
    expect(history.undo()).toBe(true);
    expect(doc.value).toBe("");
    expect(history.canUndo()).toBe(false);
    expect(history.redo()).toBe(true);
    expect(doc.value).toBe("one");
    expect(history.redo()).toBe(true);
    expect(doc.value).toBe("two");
    expect(history.canRedo()).toBe(false);
    expect(history.redo()).toBe(false);
  });

  it("a new push after an undo clears the redo stack", () => {
    const { history, doc, edit, tick } = setup();
    edit("a", "one");
    tick(5000);
    edit("b", "two");
    history.undo();
    expect(history.canRedo()).toBe(true);
    tick(5000);
    edit("c", "three");
    expect(history.canRedo()).toBe(false);
    expect(history.redo()).toBe(false);
    expect(doc.value).toBe("three");
  });

  it("leaves the step where it was when apply throws", () => {
    const { history, edit, tick } = setup();
    edit("a", "one");
    const failing = vi.fn(() => {
      throw new Error("gone");
    });
    tick(5000);
    history.push({ key: "b", before: 1, after: 2, apply: failing });
    expect(() => history.undo()).toThrow("gone");
    expect(history.canRedo()).toBe(false);
    expect(history.size()).toBe(2);
  });
});

describe("coalescing", () => {
  it("merges same-key edits within the window into one step", () => {
    const { history, doc, edit, tick } = setup();
    edit("clue:1:question", "H");
    tick(200);
    edit("clue:1:question", "He");
    tick(200);
    edit("clue:1:question", "Hey");
    expect(history.size()).toBe(1);
    history.undo();
    expect(doc.value).toBe("");
    history.redo();
    expect(doc.value).toBe("Hey");
  });

  it("measures the window from the latest edit, so steady typing keeps merging", () => {
    const { history, edit, tick } = setup();
    for (let i = 0; i < 5; i += 1) {
      edit("k", `v${i}`);
      tick(COALESCE_WINDOW_MS);
    }
    expect(history.size()).toBe(1);
  });

  it("starts a new step after a pause longer than the window", () => {
    const { history, doc, edit, tick } = setup();
    edit("k", "a");
    tick(COALESCE_WINDOW_MS + 1);
    edit("k", "ab");
    expect(history.size()).toBe(2);
    history.undo();
    expect(doc.value).toBe("a");
  });

  it("does not merge different keys", () => {
    const { history, edit } = setup();
    edit("a", "x");
    edit("b", "y");
    expect(history.size()).toBe(2);
  });

  it("does not merge into a step that was undone or redone", () => {
    const { history, doc, edit, tick } = setup();
    edit("k", "a");
    tick(5000);
    edit("k", "ab");
    history.undo();
    history.redo();
    tick(10);
    edit("k", "abc");
    expect(history.size()).toBe(3);
    history.undo();
    expect(doc.value).toBe("ab");
  });

  it("does not merge into a step that was only undone", () => {
    const { history, doc, edit, tick } = setup();
    edit("k", "a");
    tick(5000);
    edit("k", "ab");
    tick(10);
    history.undo();
    edit("k", "x");
    expect(history.size()).toBe(2);
    history.undo();
    expect(doc.value).toBe("a");
  });

  it("does not merge a coalesce: false step into a typing step", () => {
    const { history, edit } = setup();
    edit("k", "a");
    edit("k", "saved", { coalesce: false });
    expect(history.size()).toBe(2);
  });

  it("keeps a coalesce: false step on its own, such as a whole-category save", () => {
    const { history, edit } = setup();
    edit("category:1", "saved", { coalesce: false });
    edit("category:1", "saved again", { coalesce: false });
    expect(history.size()).toBe(2);
    edit("category:1", "typed");
    expect(history.size()).toBe(3);
    edit("category:1", "typed more");
    expect(history.size()).toBe(3);
  });

  it("does not merge a step into an earlier coalesce: false step", () => {
    const { history, edit } = setup();
    edit("k", "a", { coalesce: false });
    edit("k", "b");
    expect(history.size()).toBe(2);
  });
});

describe("the cap", () => {
  it("drops the oldest steps past the limit", () => {
    const { history, doc, edit, tick } = setup({ limit: 3 });
    for (const v of ["1", "2", "3", "4", "5"]) {
      edit(`k${v}`, v);
      tick(5000);
    }
    expect(history.size()).toBe(3);
    history.undo();
    history.undo();
    history.undo();
    expect(history.canUndo()).toBe(false);
    expect(doc.value).toBe("2");
  });

  it("defaults to about 100 steps", () => {
    const { history, edit, tick } = setup();
    for (let i = 0; i < HISTORY_LIMIT + 20; i += 1) {
      edit(`k${i}`, String(i));
      tick(5000);
    }
    expect(history.size()).toBe(HISTORY_LIMIT);
  });

  it("can still redo after the cap trimmed older steps", () => {
    const { history, doc, edit, tick } = setup({ limit: 2 });
    for (const v of ["1", "2", "3"]) {
      edit(`k${v}`, v);
      tick(5000);
    }
    history.undo();
    expect(doc.value).toBe("2");
    history.redo();
    expect(doc.value).toBe("3");
    expect(history.size()).toBe(2);
  });
});

describe("clear and subscribe", () => {
  it("clear forgets both stacks and does nothing when already empty", () => {
    const { history, edit, tick } = setup();
    const before = history.getVersion();
    history.clear();
    expect(history.getVersion()).toBe(before);
    edit("a", "x");
    tick(5000);
    edit("b", "y");
    history.undo();
    history.clear();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });

  it("bumps the version and tells listeners on every change, until unsubscribed", () => {
    const { history, edit, tick } = setup();
    const listener = vi.fn();
    const stop = history.subscribe(listener);
    edit("a", "x");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(history.getVersion()).toBe(1);
    history.undo();
    history.redo();
    tick(5000);
    history.clear();
    expect(listener).toHaveBeenCalledTimes(4);
    expect(history.getVersion()).toBe(4);
    history.undo(); // nothing to undo: no change
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
    edit("b", "y");
    expect(listener).toHaveBeenCalledTimes(4);
  });
});

describe("async apply", () => {
  function asyncSetup() {
    const history = createHistory({ now: () => 0 });
    const doc = { value: "" };
    let outcome: boolean | void | Error = true;
    const apply = async (v: string) => {
      await Promise.resolve();
      if (outcome instanceof Error) throw outcome;
      if (outcome !== false) doc.value = v;
      return outcome;
    };
    doc.value = "two";
    history.push({ key: "a", before: "one", after: "two", apply });
    return { history, doc, setOutcome: (o: typeof outcome) => (outcome = o) };
  }

  it("moves the step only once the save has worked", async () => {
    const { history, doc } = asyncSetup();
    const pending = history.undo();
    expect(pending).toBeInstanceOf(Promise);
    expect(history.busy()).toBe(true);
    expect(history.canUndo()).toBe(true);
    await expect(pending).resolves.toBe(true);
    expect(doc.value).toBe("one");
    expect(history.busy()).toBe(false);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);
    await expect(history.redo()).resolves.toBe(true);
    expect(doc.value).toBe("two");
  });

  it("leaves the step where it was when the save fails or throws, so it can be tried again", async () => {
    const { history, doc, setOutcome } = asyncSetup();
    setOutcome(false);
    await expect(history.undo()).resolves.toBe(false);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    setOutcome(new Error("offline"));
    await expect(history.undo()).resolves.toBe(false);
    expect(history.canUndo()).toBe(true);
    expect(history.busy()).toBe(false);
    setOutcome(true);
    await expect(history.undo()).resolves.toBe(true);
    expect(doc.value).toBe("one");
  });

  it("ignores a second undo or redo while one is running", async () => {
    const { history } = asyncSetup();
    const first = history.undo();
    expect(history.undo()).toBe(false);
    expect(history.redo()).toBe(false);
    await first;
    expect(history.canRedo()).toBe(true);
  });

  it("drops the step, not moves it, when a new edit was made while it ran", async () => {
    const { history } = asyncSetup();
    const pending = history.undo();
    history.push({ key: "b", before: "x", after: "y", apply: () => {} });
    await pending;
    expect(history.canRedo()).toBe(false);
    expect(history.size()).toBe(1);
  });
});

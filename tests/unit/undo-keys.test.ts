import { describe, expect, it, vi } from "vitest";
import { attachUndoKeys, undoShortcut, type UndoKeyEvent } from "@/lib/board/undo-keys";

const ev = (over: Partial<UndoKeyEvent> = {}): UndoKeyEvent => ({
  key: "z",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  defaultPrevented: false,
  target: { tagName: "BODY" },
  ...over,
});

describe("undoShortcut", () => {
  it("Ctrl+Z and Cmd+Z undo", () => {
    expect(undoShortcut(ev({ ctrlKey: true }))).toBe("undo");
    expect(undoShortcut(ev({ metaKey: true }))).toBe("undo");
  });

  it("Ctrl+Y, Cmd+Y, Ctrl+Shift+Z and Cmd+Shift+Z redo", () => {
    expect(undoShortcut(ev({ key: "y", ctrlKey: true }))).toBe("redo");
    expect(undoShortcut(ev({ key: "y", metaKey: true }))).toBe("redo");
    // Shift makes the key "Z" in most browsers.
    expect(undoShortcut(ev({ key: "Z", ctrlKey: true, shiftKey: true }))).toBe("redo");
    expect(undoShortcut(ev({ key: "Z", metaKey: true, shiftKey: true }))).toBe("redo");
  });

  it("leaves plain keys, Alt combos and Ctrl+Shift+Y alone", () => {
    expect(undoShortcut(ev())).toBeNull();
    expect(undoShortcut(ev({ key: "y" }))).toBeNull();
    expect(undoShortcut(ev({ ctrlKey: true, altKey: true }))).toBeNull();
    expect(undoShortcut(ev({ key: "Y", ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(undoShortcut(ev({ key: "x", ctrlKey: true }))).toBeNull();
  });

  it("leaves typing in a field to the field's own undo", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT", "input"]) {
      expect(undoShortcut(ev({ ctrlKey: true, target: { tagName } }))).toBeNull();
    }
    expect(undoShortcut(ev({ ctrlKey: true, target: { tagName: "DIV", isContentEditable: true } }))).toBeNull();
  });

  it("works with the side panel open while focus is on a button in it", () => {
    expect(undoShortcut(ev({ ctrlKey: true, target: { tagName: "BUTTON" } }))).toBe("undo");
  });

  it("ignores a held-down key repeating and an event another handler took", () => {
    expect(undoShortcut(ev({ ctrlKey: true, repeat: true }))).toBeNull();
    expect(undoShortcut(ev({ ctrlKey: true, defaultPrevented: true }))).toBeNull();
  });
});

describe("attachUndoKeys", () => {
  function fakeTarget() {
    const listeners = new Set<(e: KeyboardEvent) => void>();
    return {
      listeners,
      addEventListener: (_: "keydown", l: (e: KeyboardEvent) => void) => listeners.add(l),
      removeEventListener: (_: "keydown", l: (e: KeyboardEvent) => void) => listeners.delete(l),
      fire(e: UndoKeyEvent & { preventDefault: () => void }) {
        for (const l of listeners) l(e as unknown as KeyboardEvent);
      },
    };
  }

  it("calls the move and stops the browser's own handling, then removes the listener", () => {
    const target = fakeTarget();
    const act = vi.fn();
    const stop = attachUndoKeys(target, act);
    const preventDefault = vi.fn();
    target.fire({ ...ev({ ctrlKey: true }), preventDefault });
    target.fire({ ...ev({ key: "y", ctrlKey: true }), preventDefault });
    expect(act.mock.calls).toEqual([["undo"], ["redo"]]);
    expect(preventDefault).toHaveBeenCalledTimes(2);

    stop();
    expect(target.listeners.size).toBe(0);
  });

  it("does not prevent the default inside a text field", () => {
    const target = fakeTarget();
    const act = vi.fn();
    attachUndoKeys(target, act);
    const preventDefault = vi.fn();
    target.fire({ ...ev({ ctrlKey: true, target: { tagName: "TEXTAREA" } }), preventDefault });
    expect(act).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

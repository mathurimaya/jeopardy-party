/** The parts of a keyboard event the undo shortcuts need, so they can be tested without a DOM. */
export type UndoKeyEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  target: unknown;
};

function isTyping(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

/**
 * Ctrl/Cmd+Z is undo; Ctrl/Cmd+Y and Ctrl/Cmd+Shift+Z are redo. Returns null when the
 * board should leave the key alone: typing in a field (the field's own undo runs),
 * Alt held, a held-down key repeating (each step is a save), or another handler took it.
 * The side panel is not modal, so the shortcuts work with it open outside its fields.
 */
export function undoShortcut(event: UndoKeyEvent): "undo" | "redo" | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  if (event.repeat || event.defaultPrevented || isTyping(event.target)) return null;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && !event.shiftKey) return "redo";
  return null;
}

type KeyTarget = {
  addEventListener(type: "keydown", listener: (event: KeyboardEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyboardEvent) => void): void;
};

/** Listens on `target` and calls `act` for each shortcut; returns the cleanup that stops it. */
export function attachUndoKeys(target: KeyTarget, act: (move: "undo" | "redo") => void): () => void {
  const listener = (event: KeyboardEvent) => {
    const move = undoShortcut(event);
    if (!move) return;
    event.preventDefault();
    act(move);
  };
  target.addEventListener("keydown", listener);
  return () => target.removeEventListener("keydown", listener);
}

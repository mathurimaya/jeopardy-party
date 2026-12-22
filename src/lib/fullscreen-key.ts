/** The parts of a keyboard event the full-screen key needs, so it can be tested without a DOM. */
export type FullscreenKeyEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  target: unknown;
};

/** The parts of `document` the full-screen toggle uses. Every API is optional (older browsers). */
export type FullscreenDocument = {
  fullscreenElement?: unknown;
  exitFullscreen?: () => Promise<void> | void;
  documentElement: { requestFullscreen?: () => Promise<void> | void };
};

type KeyTarget = {
  addEventListener(type: "keydown", listener: (event: KeyboardEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyboardEvent) => void): void;
};

function isTyping(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

/**
 * Plain F toggles full screen. Anything with Ctrl, Cmd, Alt or Shift is left to the
 * browser (so Ctrl+F / Cmd+F find still works), as is F typed into a field.
 * Returns true when it acted. Never throws: a missing API or a rejected promise is a no-op.
 */
export function handleFullscreenKey(event: FullscreenKeyEvent, doc: FullscreenDocument): boolean {
  if (event.key !== "f" && event.key !== "F") return false;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
  if (event.repeat || event.defaultPrevented || isTyping(event.target)) return false;
  try {
    const result = doc.fullscreenElement
      ? doc.exitFullscreen?.()
      : doc.documentElement.requestFullscreen?.();
    if (result === undefined) return false;
    Promise.resolve(result).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/** Starts listening for the F key on `target`; returns the cleanup that stops it. */
export function attachFullscreenKey(target: KeyTarget, doc: FullscreenDocument): () => void {
  const listener = (event: FullscreenKeyEvent) => {
    handleFullscreenKey(event, doc);
  };
  target.addEventListener("keydown", listener);
  return () => target.removeEventListener("keydown", listener);
}

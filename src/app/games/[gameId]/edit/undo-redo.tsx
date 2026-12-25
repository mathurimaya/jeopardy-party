"use client";

import { Button } from "@/components/ui/button";

/** Names a history step from its key, for "Undo clue edit" and the announcement. */
export function stepName(key: string | null): string {
  if (!key) return "edit";
  if (key.startsWith("eureka:")) return "Double Eureka! change";
  if (key.startsWith("final:")) return key.endsWith(":accept") ? "AI suggestion" : "Final Round edit";
  if (key.startsWith("category:")) return "category edit";
  if (key.startsWith("clue:")) return key.endsWith(":accept") ? "AI suggestion" : "clue edit";
  return "edit";
}

export type UndoRedoProps = {
  canUndo: boolean;
  canRedo: boolean;
  undoKey: string | null;
  redoKey: string | null;
  /** Both off while an undo or redo is saving. */
  busy: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** What was last undone or redone, read out by screen readers. */
  announcement: string;
};

// Keeps focus where it was (such as in the open side panel) when the button is clicked.
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/** Undo and Redo pills for the editor's sticky top bar. */
export function UndoRedo({ canUndo, canRedo, undoKey, redoKey, busy, onUndo, onRedo, announcement }: UndoRedoProps) {
  const undoLabel = `Undo ${stepName(undoKey)}`;
  const redoLabel = `Redo ${stepName(redoKey)}`;
  return (
    // Owned by the side panel, so pressing Undo with it open doesn't close it.
    <div data-panel-owned className="flex items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        aria-label={canUndo ? undoLabel : "Undo"}
        title={canUndo ? undoLabel : "Nothing to undo"}
        disabled={!canUndo || busy}
        onMouseDown={keepFocus}
        onClick={onUndo}
      >
        Undo
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label={canRedo ? redoLabel : "Redo"}
        title={canRedo ? redoLabel : "Nothing to redo"}
        disabled={!canRedo || busy}
        onMouseDown={keepFocus}
        onClick={onRedo}
      >
        Redo
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

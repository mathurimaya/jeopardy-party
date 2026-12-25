import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { stepName, UndoRedo, type UndoRedoProps } from "@/app/games/[gameId]/edit/undo-redo";
import { createHistory } from "@/lib/board/history";

const props = (over: Partial<UndoRedoProps> = {}): UndoRedoProps => ({
  canUndo: false,
  canRedo: false,
  undoKey: null,
  redoKey: null,
  busy: false,
  onUndo: vi.fn(),
  onRedo: vi.fn(),
  announcement: "",
  ...over,
});

const html = (p: UndoRedoProps) => renderToStaticMarkup(createElement(UndoRedo, p)).replaceAll("<!-- -->", "");

/** The two Button elements UndoRedo returns, so their handlers can be called. */
function buttons(p: UndoRedoProps): ReactElement<{ onClick: () => void; onMouseDown: (e: { preventDefault: () => void }) => void }>[] {
  const root = UndoRedo(p) as ReactElement<{ children: ReactNode }>;
  const kids = ([] as ReactNode[]).concat(root.props.children);
  return kids.filter((k): k is ReactElement<never> => isValidElement(k) && k.type !== "p") as never;
}

describe("stepName", () => {
  it("names each kind of step", () => {
    expect(stepName("clue:a:clueText")).toBe("clue edit");
    expect(stepName("clue:a:accept")).toBe("AI suggestion");
    expect(stepName("final:g:answer")).toBe("Final Round edit");
    expect(stepName("final:g:accept")).toBe("AI suggestion");
    expect(stepName("category:c")).toBe("category edit");
    expect(stepName("eureka:a")).toBe("Double Eureka! change");
    expect(stepName("other")).toBe("edit");
    expect(stepName(null)).toBe("edit");
  });
});

describe("UndoRedo", () => {
  it("disables both buttons on an empty history", () => {
    const out = html(props());
    expect(out.match(/disabled=""/g)).toHaveLength(2);
    expect(out).toContain('aria-label="Undo"');
    expect(out).toContain('aria-label="Redo"');
  });

  it("names the step each button would put back", () => {
    const out = html(props({ canUndo: true, undoKey: "clue:a:clueText", canRedo: true, redoKey: "category:c" }));
    expect(out).not.toContain('disabled=""');
    expect(out).toContain('aria-label="Undo clue edit"');
    expect(out).toContain('aria-label="Redo category edit"');
  });

  it("disables both while an undo or redo is saving", () => {
    const out = html(props({ canUndo: true, canRedo: true, busy: true }));
    expect(out.match(/disabled=""/g)).toHaveLength(2);
  });

  it("announces what was undone in a polite live region", () => {
    expect(html(props({ announcement: "Undid clue edit" }))).toContain(
      '<p role="status" aria-live="polite" class="sr-only">Undid clue edit</p>',
    );
  });

  it("calls undo and redo on click", () => {
    const p = props({ canUndo: true, canRedo: true });
    const [undo, redo] = buttons(p);
    undo.props.onClick();
    expect(p.onUndo).toHaveBeenCalledTimes(1);
    expect(p.onRedo).not.toHaveBeenCalled();
    redo.props.onClick();
    expect(p.onRedo).toHaveBeenCalledTimes(1);
  });

  it("keeps focus where it was (such as in the side panel) on mouse down", () => {
    const preventDefault = vi.fn();
    for (const button of buttons(props({ canUndo: true, canRedo: true }))) button.props.onMouseDown({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });
});

describe("history undoKey / redoKey", () => {
  it("report the step each move would put back", () => {
    const h = createHistory();
    expect(h.undoKey()).toBeNull();
    h.push({ key: "clue:a:clueText", before: 1, after: 2, apply: () => {} });
    expect(h.undoKey()).toBe("clue:a:clueText");
    expect(h.redoKey()).toBeNull();
    h.undo();
    expect(h.undoKey()).toBeNull();
    expect(h.redoKey()).toBe("clue:a:clueText");
  });
});

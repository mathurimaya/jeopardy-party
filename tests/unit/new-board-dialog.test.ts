import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createHistory } from "@/lib/board/history";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({ rebuildBoardAction: vi.fn() }));

const { DialogActions, NewBoardDialog, boardChange, confirmRebuild, NEW_BOARD_WARNING } = await import("@/app/games/[gameId]/edit/new-board-dialog");

const choices = { rounds: "2", pack: "christmas", difficulty: "hard" };

const props = (extra: Record<string, unknown> = {}) => ({
  gameId: "g1",
  title: "Change theme",
  choices: { rounds: "1" },
  onCancel: vi.fn(),
  onDone: vi.fn(),
  clearHistory: vi.fn(),
  send: vi.fn(),
  ...extra,
});

const html = (extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(NewBoardDialog, props(extra))).replaceAll("<!-- -->", "");

/** The dialog's element tree, rendered inside a component so its hooks run. */
function tree(extra: Record<string, unknown>) {
  const found: { props: Record<string, never> }[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object" || !("props" in node)) return;
    found.push(node as never);
    walk((node as { props: { children?: unknown } }).props.children);
  };
  const Probe = () => {
    const element = NewBoardDialog(props(extra) as never);
    walk(element);
    return element;
  };
  renderToStaticMarkup(createElement(Probe));
  return found.map((node) => node.props as Record<string, unknown>);
}

describe("boardChange", () => {
  const saved = { pack: "christmas", themeText: null, difficulty: "hard" as const, mixClassic: false };

  it("keeps the other choices and puts the picked one in", () => {
    expect(boardChange(2, saved, "difficulty", "easy")).toEqual({ rounds: "2", pack: "christmas", difficulty: "easy" });
    expect(boardChange(2, saved, "rounds", "1")).toEqual({ rounds: "1", pack: "christmas", difficulty: "hard" });
    expect(boardChange(1, null, "pack", "regular")).toEqual({ rounds: "1", pack: "regular", difficulty: undefined });
  });
});

describe("NewBoardDialog", () => {
  it("only confirms when every choice is known", () => {
    const markup = html({ choices: { rounds: "2", pack: "christmas", difficulty: "hard" } });
    expect(markup).toContain('<input type="hidden" name="rounds" value="2"/>');
    expect(markup).toContain('<input type="hidden" name="pack" value="christmas"/>');
    expect(markup).toContain('<input type="hidden" name="difficulty" value="hard"/>');
    expect(markup).toContain("Hard difficulty");
    expect(markup).not.toContain('type="radio"');
    expect(markup).toMatch(/id="new-board-title"[^>]*>Change theme<\/h2>/);
    expect(markup).toContain(NEW_BOARD_WARNING);
    expect(NEW_BOARD_WARNING).toBe("Changing these builds a new board and replaces your edits.");
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
  });

  it("asks for all the choices when one is not known", () => {
    const one = html();
    for (const text of ["Rounds", "Theme", "Difficulty", "Cancel", "Build new board"]) expect(one).toContain(text);
    expect(one).toContain('name="rounds" checked="" value="1"');
    expect(one).toContain('<option value="regular" selected="">');
    expect(one).toContain('name="difficulty" checked="" value="mixed"');
    const typed = html({ choices: { rounds: "2", pack: "custom", difficulty: "hard" }, typedTheme: "Pirates" });
    expect(typed).toContain('name="difficulty" checked="" value="hard"');
    expect(typed).toContain('<option value="custom" selected="">');
    expect(typed).toContain('value="Pirates"');
    expect(typed).not.toContain("will be replaced.");
    const listed = html({ choices: { rounds: "2", pack: "regular" }, typedTheme: "Pirates" });
    expect(listed).toContain("Your typed theme \u201cPirates\u201d will be replaced.");
  });

  it("offers a typed theme when the theme is changed", () => {
    const markup = html({ choices: { rounds: "1", pack: "custom", difficulty: "mixed" } });
    expect(markup).toContain('name="theme"');
    expect(markup).toContain('maxLength="200"');
    expect(markup).toContain("Type your own\u2026");
    expect(markup).toContain("Difficulty doesn\u2019t apply to a typed theme.");
    expect(html()).not.toContain("apply to a typed theme");
  });

  it("says what the wait is for, and blocks a second submit", () => {
    const actions = (pending: boolean, writing: boolean) =>
      renderToStaticMarkup(createElement(DialogActions, { pending, writing, onCancel: vi.fn() }));
    expect(actions(true, true)).toContain("Writing your board\u2026");
    expect(actions(true, true)).toContain('role="status"');
    expect(actions(true, true).match(/disabled=""/g)).toHaveLength(2);
    expect(actions(true, false)).toContain("Building\u2026");
    expect(actions(true, false)).not.toContain('role="status"');
    expect(actions(false, false)).toContain("Build new board");
  });

  it("Cancel and Escape change nothing", () => {
    const onCancel = vi.fn();
    const send = vi.fn();
    const all = tree({ onCancel, send });
    (all.find((p) => p.writing === false)!.onCancel as () => void)();
    const preventDefault = vi.fn();
    (all.find((p) => p.onKeyDown)!.onKeyDown as (e: unknown) => void)({ key: "Escape", preventDefault });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(preventDefault).toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("confirmRebuild", () => {
  it("sends the choices and clears the undo history after a successful rebuild", async () => {
    const history = createHistory();
    history.push({ label: "edit", undo: async () => {}, redo: async () => {} } as never);
    expect(history.canUndo()).toBe(true);
    const send = vi.fn().mockResolvedValue({ status: "saved" });
    expect(await confirmRebuild({ gameId: "g1", choices, send, clearHistory: () => history.clear() })).toEqual({ ok: true });
    const form = send.mock.calls[0][0] as FormData;
    expect([form.get("gameId"), form.get("rounds"), form.get("pack"), form.get("difficulty")]).toEqual(["g1", "2", "christmas", "hard"]);
    expect(history.canUndo()).toBe(false);
  });

  it("leaves the undo history alone when the rebuild fails or throws", async () => {
    const clearHistory = vi.fn();
    for (const send of [
      vi.fn().mockResolvedValue({ status: "error", reason: "live", message: "Live." }),
      vi.fn().mockResolvedValue({ status: "signed_out" }),
      vi.fn().mockRejectedValue(new Error("network")),
    ]) {
      expect(await confirmRebuild({ gameId: "g1", choices, send, clearHistory })).toMatchObject({ ok: false });
    }
    expect(clearHistory).not.toHaveBeenCalled();
  });

  it("sends a typed theme, and a failure returns the message and keeps the history", async () => {
    const clearHistory = vi.fn();
    const send = vi.fn().mockResolvedValue({ status: "error", reason: "ai", message: "Too long." });
    const typed = { rounds: "1", pack: "custom", difficulty: "mixed", theme: "Pirates" };
    expect(await confirmRebuild({ gameId: "g1", choices: typed, send, clearHistory })).toEqual({ ok: false, message: "Too long." });
    expect((send.mock.calls[0][0] as FormData).get("theme")).toBe("Pirates");
    expect(clearHistory).not.toHaveBeenCalled();
  });

  it("waits for the server's answer before clearing history, even if the host has left the dialog", async () => {
    let finish!: (state: unknown) => void;
    const send = vi.fn(() => new Promise<never>((resolve) => (finish = resolve as never)));
    const clearHistory = vi.fn();
    const outcome = confirmRebuild({ gameId: "g1", choices, send, clearHistory });
    expect(clearHistory).not.toHaveBeenCalled();
    finish({ status: "saved" });
    expect(await outcome).toEqual({ ok: true });
    expect(clearHistory).toHaveBeenCalledTimes(1);
  });

  it("returns the server's message", async () => {
    const send = vi.fn().mockResolvedValue({ status: "error", reason: "live", message: "Live now." });
    expect(await confirmRebuild({ gameId: "g1", choices, send, clearHistory: vi.fn() })).toEqual({ ok: false, message: "Live now." });
  });
});

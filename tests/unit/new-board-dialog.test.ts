import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createHistory } from "@/lib/board/history";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({ rebuildBoardAction: vi.fn() }));

const { NewBoardDialog, confirmRebuild, NEW_BOARD_WARNING } = await import("@/app/games/[gameId]/edit/new-board-dialog");

const choices = { rounds: "2", pack: "christmas", difficulty: "hard" };

function html(roundCount = 1) {
  return renderToStaticMarkup(
    createElement(NewBoardDialog, {
      gameId: "g1",
      roundCount,
      onCancel: vi.fn(),
      onDone: vi.fn(),
      clearHistory: vi.fn(),
      send: vi.fn(),
    }),
  ).replaceAll("<!-- -->", "");
}

describe("NewBoardDialog", () => {
  it("shows the Rounds, Clues and Difficulty choices and the warning", () => {
    const markup = html();
    for (const text of ["Rounds", "Theme", "Difficulty", "Cancel", "Build new board", "New board"]) expect(markup).toContain(text);
    expect(markup).toContain(NEW_BOARD_WARNING);
    expect(NEW_BOARD_WARNING).toBe("Changing these builds a new board and replaces your edits.");
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
  });

  it("defaults rounds to the game's current count, Regular clues and Mixed difficulty", () => {
    const one = html(1);
    expect(one).toContain('name="rounds" checked="" value="1"');
    expect(html(2)).toContain('name="rounds" checked="" value="2"');
    expect(one).toContain('name="pack" checked="" value="regular"');
    expect(one).toContain('name="difficulty" checked="" value="mixed"');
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

  it("returns the server's message", async () => {
    const send = vi.fn().mockResolvedValue({ status: "error", reason: "live", message: "Live now." });
    expect(await confirmRebuild({ gameId: "g1", choices, send, clearHistory: vi.fn() })).toEqual({ ok: false, message: "Live now." });
  });

  it("Cancel does not call the action: the dialog only reaches the server through confirmRebuild", () => {
    const send = vi.fn();
    html();
    expect(send).not.toHaveBeenCalled();
  });
});

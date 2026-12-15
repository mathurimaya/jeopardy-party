import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Board } from "@/lib/board/load";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));

const { BoardEditor } = await import("@/app/games/[gameId]/edit/board-editor");
const { CluePanel, SaveStatusLine } = await import("@/app/games/[gameId]/edit/clue-panel");

const HOSTILE = '<img src=x onerror="alert(1)">';

const board = (finalRound: Board["finalRound"], enabled: boolean): Board => ({
  game: { id: "g1", name: "Party", scheduled_date: "2026-12-16", round_count: 1, final_round_enabled: enabled },
  rounds: [
    {
      round: 1,
      categories: [
        {
          id: "cat",
          position: 0,
          title: HOSTILE,
          clues: [{ id: "a", row: 0, value: 200, clue_text: "A clue", answer: "An answer", is_double_eureka: false }],
        },
        null,
      ],
    },
  ],
  finalRound,
});

const render = (value: Board) =>
  renderToStaticMarkup(createElement(BoardEditor, { board: value })).replaceAll("<!-- -->", "");

describe("BoardEditor", () => {
  const final = { category: "Space", clue_text: "Final clue", answer: "Final answer" };

  it("offers each category and clue for editing, with no Save button", () => {
    const html = render(board(final, true));
    expect(html).toContain("Rename category (Round 1, column 1): ");
    expect(html).toContain("Edit clue: ");
    expect(html).toContain("A clue");
    expect(html).toContain("An answer");
    expect(html).toContain("Changes save automatically.");
    expect(html).not.toMatch(/>Save</);
    expect(html).not.toContain("<dialog");
  });

  it("gives the Final Round fields with limits and counters", () => {
    const html = render(board(final, true));
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("5/100 characters");
    expect(html).toContain("10/500 characters");
    expect(html).toContain("12/200 characters");
  });

  it("leaves out the Final Round when it is off, and says when it has no clue", () => {
    expect(render(board(null, false))).not.toContain("Final Round");
    expect(render(board(null, true))).toContain("No Final Round clue yet.");
  });

  it("escapes host text", () => {
    const html = render(board(null, false));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("CluePanel", () => {
  it("has clue and answer fields with limits and counters", () => {
    const html = renderToStaticMarkup(
      createElement(CluePanel, {
        cell: "Round 1, Films, 200",
        clueText: "A clue",
        answer: "An answer",
        view: { status: "saved", error: null },
        onChange: () => {},
        onFlush: () => {},
        onClose: () => {},
      }),
    ).replaceAll("<!-- -->", "");
    expect(html).toContain("Round 1, Films, 200");
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("6/500 characters");
    expect(html).toContain("9/200 characters");
    expect(html).toContain("Saved");
  });
});

describe("SaveStatusLine", () => {
  const line = (status: "saving" | "error", error: string | null) =>
    renderToStaticMarkup(createElement(SaveStatusLine, { view: { status, error }, onRetry: () => {} }));

  it("shows progress, or the error with a way to try again", () => {
    expect(line("saving", null)).toContain("Saving…");
    const failed = line("error", "No connection.");
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("No connection.");
    expect(failed).toContain("Try again");
  });
});

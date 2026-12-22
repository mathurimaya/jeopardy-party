import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Board } from "@/lib/board/load";

const updateGameSettingsAction = vi.fn();
vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
  updateGameSettingsAction,
  rebuildBoardAction: vi.fn(),
}));

const { SettingsPanel, saveSettings, settingsDraft, settingsErrors } = await import("@/app/games/[gameId]/edit/settings-panel");
const { BoardEditor } = await import("@/app/games/[gameId]/edit/board-editor");

const game = { name: "Holiday Night", scheduled_date: "2026-12-24", final_round_enabled: true };
const idle = { status: "idle", error: null } as const;

const render = (values = settingsDraft(game), extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(SettingsPanel, { values, roundCount: 2, view: idle, onChange: () => {}, onFlush: () => {}, onClose: () => {}, ...extra }),
  ).replaceAll("<!-- -->", "");

describe("SettingsPanel", () => {
  it("renders name, date and Final Round from the game, with Rounds and New board", () => {
    const html = render();
    expect(html).toContain('value="Holiday Night"');
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-12-24"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Rounds");
    expect(html).toContain("New board…");
    expect(html).not.toContain("Pack");
    expect(html).not.toContain("Difficulty");
  });

  it("enables New board only when it has somewhere to go", () => {
    const disabledNewBoard = /<button(?:(?!<\/button>)[^])*disabled=""(?:(?!<\/button>)[^])*New board/;
    expect(render()).toMatch(disabledNewBoard);
    expect(render(settingsDraft(game), { onNewBoard: () => {} })).not.toMatch(disabledNewBoard);
  });

  it("shows the switch off for a game without a Final Round", () => {
    expect(render(settingsDraft({ ...game, final_round_enabled: false }))).toContain('aria-checked="false"');
  });

  it("shows the form's error for an invalid name or date", () => {
    const html = render({ name: "  ", date: "", finalRound: "true" });
    expect(html).toContain("Enter a name for the game.");
    expect(html).toContain("Choose a date for the game.");
  });
});

describe("saveSettings", () => {
  it("does not call the action for an invalid name and says why", async () => {
    updateGameSettingsAction.mockClear();
    const save = saveSettings("g1", updateGameSettingsAction);
    expect(await save({ name: "", date: "2026-12-24", finalRound: "true" })).toEqual({ ok: false, message: "Enter a name for the game." });
    expect(await save({ name: "x".repeat(121), date: "2026-12-24", finalRound: "true" })).toMatchObject({ ok: false });
    expect(await save({ name: "Ok", date: "2026-02-30", finalRound: "true" })).toEqual({ ok: false, message: "Enter a real date." });
    expect(updateGameSettingsAction).not.toHaveBeenCalled();
  });

  it("sends gameId, name, date and finalRound for valid input", async () => {
    updateGameSettingsAction.mockResolvedValue({ status: "saved" });
    const save = saveSettings("g1", updateGameSettingsAction);
    expect(await save({ name: "Ok", date: "2026-12-24", finalRound: "false" })).toEqual({ ok: true });
    const form = updateGameSettingsAction.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(form)).toEqual({ gameId: "g1", name: "Ok", date: "2026-12-24", finalRound: "false" });
  });

  it("passes on the server's refusal, such as a live game", async () => {
    updateGameSettingsAction.mockResolvedValue({ status: "error", reason: "live", message: "This game is live right now, so its settings can't be changed." });
    const result = await saveSettings("g1", updateGameSettingsAction)({ name: "Ok", date: "2026-12-24", finalRound: "true" });
    expect(result).toEqual({ ok: false, message: "This game is live right now, so its settings can't be changed." });
  });

  it("settingsErrors accepts exactly 120 characters", () => {
    expect(settingsErrors({ name: "x".repeat(120), date: "2026-12-24" })).toEqual({});
  });
});

describe("Settings button in the game page header", () => {
  const board: Board = {
    game: { id: "g1", ...{ name: "Party", scheduled_date: "2026-12-16", round_count: 1, final_round_enabled: false } },
    rounds: [{ round: 1, categories: [null] }],
    finalRound: null,
  };

  it("is a collapsed panel trigger until pressed", () => {
    const html = renderToStaticMarkup(
      createElement(BoardEditor, { board, header: { title: "Party", settings: true } }),
    ).replaceAll("<!-- -->", "");
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*data-panel-trigger[^>]*>Settings<\/button>/);
    expect(html).not.toContain('aria-label="Settings"');
  });

  it("shows no Settings button without the header option", () => {
    const html = renderToStaticMarkup(createElement(BoardEditor, { board })).replaceAll("<!-- -->", "");
    expect(html).not.toContain(">Settings<");
  });
});

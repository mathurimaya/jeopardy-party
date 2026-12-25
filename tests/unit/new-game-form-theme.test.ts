import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { NewGameState } from "@/app/games/new/actions";

const actionState = vi.hoisted(() => ({ state: { status: "idle" } as unknown, pending: false }));
vi.mock("react", async (importOriginal) => {
  const real = await importOriginal<typeof import("react")>();
  return { ...real, useActionState: () => [actionState.state, () => {}, actionState.pending] };
});
vi.mock("@/app/games/new/actions", () => ({ createAnyGameAction: vi.fn() }));

const { NewGameForm } = await import("@/app/games/new/new-game-form");

const render = (state: NewGameState, pending = false) => {
  actionState.state = state;
  actionState.pending = pending;
  return renderToStaticMarkup(createElement(NewGameForm, { requestId: "r1" }));
};

const values = { name: "Party", date: "2026-12-28", rounds: "2", finalRound: true, pack: "custom", difficulty: "mixed", theme: "Pirates" };

describe("New game: Type your own theme", () => {
  it("offers the option but hides the theme field until it is picked", () => {
    const markup = render({ status: "idle" });
    expect(markup).toContain('value="custom"');
    expect(markup).toContain("Type your own\u2026");
    expect(markup).not.toContain('name="theme"');
  });

  it("shows the theme field with a length limit, keeping the typed theme after an error", () => {
    const markup = render({ status: "invalid", errors: { form: "The AI couldn't write a board right now. Nothing was created." }, values });
    expect(markup).toMatch(/name="theme"[^>]*maxLength="200"|maxLength="200"[^>]*name="theme"/);
    expect(markup).toContain('value="Pirates"');
    expect(markup).toContain("Try again, or pick one of the listed themes.");
  });

  it("disables the submit button while the game is being made", () => {
    const markup = render({ status: "idle" }, true);
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });

  it("New board keeps only the listed themes", async () => {
    const { BoardChoices } = await import("@/app/games/new/board-choices");
    expect(renderToStaticMarkup(createElement(BoardChoices, {}))).not.toContain('value="custom"');
  });
});

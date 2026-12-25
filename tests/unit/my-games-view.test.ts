import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { confirmEndGame } from "@/app/games/end-game-button";
import { MyGamesView } from "@/components/host/my-games-view";
import { END_GAME_CONFIRM } from "@/lib/game/end-game";
import type { GameListEntry } from "@/lib/games/queries";

vi.mock("@/app/games/[gameId]/launch-button", () => ({ LaunchButton: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/app/games/actions", () => ({ endGameAction: vi.fn() }));
vi.mock("@/app/games/game-actions", () => ({ GameActions: () => null }));
vi.mock("@/components/host/host-top-bar", () => ({ HostTopBar: () => null }));

const base = { scheduled_date: "2026-12-28", round_count: 2 as const, final_round_enabled: true };
const games: GameListEntry[] = [
  { ...base, id: "g1", name: "Running Night", live: true },
  { ...base, id: "g2", name: "Quiet Night", live: false },
];

function render(list: GameListEntry[]): string {
  return renderToStaticMarkup(createElement(MyGamesView, { email: null, games: list }));
}

describe("MyGamesView Live badge", () => {
  it("shows one live pill, on the live game's row only", () => {
    const html = render(games);
    expect(html.match(/data-pill="live"/g)).toHaveLength(1);
    const rows = html.split("<li ").slice(1);
    expect(rows[0]).toContain("Live</span>");
    expect(rows[1]).not.toContain("data-pill");
  });

  it("shows no pill when no game is live", () => {
    expect(render(games.map((g) => ({ ...g, live: false })))).not.toContain("data-pill");
  });

  it("offers End game on the live game's row only", () => {
    const html = render(games);
    expect(html.match(/aria-label="End game [^"]*"/g)).toEqual(['aria-label="End game Running Night"']);
    const rows = html.split("<li ").slice(1);
    expect(rows[0]).toContain(">End game</button>");
    expect(rows[1]).not.toContain("End game");
    expect(render(games.map((g) => ({ ...g, live: false })))).not.toContain("End game");
  });
});

describe("MyGamesView links", () => {
  it("points every game link at the game page, never at /edit", () => {
    const html = render(games);
    expect(html).toContain('href="/games/g1"');
    expect(html).toContain('href="/games/g2"');
    expect(html).not.toContain("/edit");
  });
});

describe("confirmEndGame", () => {
  it("does nothing when the host cancels", () => {
    const end = vi.fn();
    confirmEndGame(() => false, end);
    expect(end).not.toHaveBeenCalled();
  });

  it("ends the game once confirmed, after warning that it can't be undone", () => {
    const end = vi.fn();
    const confirm = vi.fn(() => true);
    confirmEndGame(confirm, end);
    expect(confirm).toHaveBeenCalledWith(END_GAME_CONFIRM);
    expect(END_GAME_CONFIRM).toContain("can't be undone");
    expect(end).toHaveBeenCalledTimes(1);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MyGamesView } from "@/components/host/my-games-view";
import type { GameListEntry } from "@/lib/games/queries";

vi.mock("@/app/games/[gameId]/launch-button", () => ({ LaunchButton: () => null }));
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

  it("hints that a live game must be ended before editing, on its row only", () => {
    const html = render(games);
    expect(html.match(/End the game to edit it/g)).toHaveLength(1);
    const rows = html.split("<li ").slice(1);
    expect(rows[0]).toContain("End the game to edit it");
    expect(rows[1]).not.toContain("End the game to edit it");
    expect(render(games.map((g) => ({ ...g, live: false })))).not.toContain("End the game to edit it");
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

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { needsReload } from "@/lib/game/control";
import type { GameState, PlayerState } from "@/lib/game/engine";
import type { HostView } from "@/lib/game/host-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/games/[gameId]/control/actions", () => ({
  endSessionAction: vi.fn(),
  hostEventAction: vi.fn(),
  hostViewAction: vi.fn(),
}));
vi.mock("@/lib/game/use-live-session", () => ({ useLiveSession: () => null }));
vi.mock("@/components/host/pending-rejoins", () => ({ PendingRejoins: () => null }));

const { ControlPanel } = await import("@/app/games/[gameId]/control/control-panel");

const NOTE = "Waiting for players to join";
const ada: PlayerState = { id: "ada", name: "Ada", score: 0, removed: false };

function view(players: PlayerState[], version = 1, phase: GameState["phase"] = "lobby"): HostView {
  const state: GameState = {
    gameId: "game-1",
    roundCount: 1,
    finalRoundEnabled: false,
    hasFinalClue: false,
    phase,
    round: 1,
    categories: [],
    clues: [],
    players,
    activeClueId: null,
    lockedOutPlayerIds: [],
    buzz: null,
    doubleEureka: null,
    final: null,
  };
  return { sessionId: "s", gameId: "game-1", version, serverNow: 0, state, ended: false, finalRound: null, finalEntries: [] };
}

const render = (initialView: HostView) => renderToStaticMarkup(createElement(ControlPanel, { initialView }));
const startButton = (html: string) => html.match(/<button[^>]*>Start<\/button>/)?.[0] ?? "";

describe("Control panel lobby", () => {
  it.each([
    ["nobody has joined", []],
    ["the only player was removed", [{ ...ada, removed: true }]],
  ])("disables Start and says why when %s", (_label, players) => {
    const html = render(view(players));
    expect(startButton(html)).toContain('disabled=""');
    expect(html).toContain(NOTE);
  });

  it("enables Start, with no note, once a player joins", () => {
    const empty = view([]);
    // The live signal for the join is newer, so the panel reloads its view.
    expect(needsReload({ version: 2 }, empty)).toBe(true);
    const html = render(view([ada], 2));
    expect(startButton(html)).not.toBe("");
    expect(startButton(html)).not.toContain('disabled=""');
    expect(html).not.toContain(NOTE);
  });
});

describe("Back to lobby", () => {
  it("shows on the How to play step only", () => {
    const html = render(view([ada], 2, "how_to_play"));
    const back = html.match(/<button[^>]*>Back to lobby<\/button>/)?.[0] ?? "";
    expect(back).not.toBe("");
    expect(back).not.toContain('disabled=""');
    for (const phase of ["lobby", "board", "round_scoreboard", "game_over"] as const) {
      expect(render(view([ada], 2, phase))).not.toContain("Back to lobby");
    }
  });
});

describe("Join QR button", () => {
  const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*>${label}</button>`))?.[0] ?? "";
  const showing = (v: HostView): HostView => ({ ...v, state: { ...v.state, showJoinQr: true } });

  it.each(["how_to_play", "board", "round_scoreboard"] as const)("toggles in %s", (phase) => {
    const off = render(view([ada], 2, phase));
    expect(button(off, "Show join QR")).not.toBe("");
    expect(button(off, "Show join QR")).not.toContain('disabled=""');
    const on = render(showing(view([ada], 2, phase)));
    expect(button(on, "Hide join QR")).not.toBe("");
    expect(on).not.toContain("Show join QR");
  });

  it.each([
    "lobby",
    "clue",
    "buzzers_open",
    "buzz_won",
    "double_eureka_wager",
    "double_eureka_clue",
    "final",
    "final_wagers",
    "final_clue",
    "final_reveal",
  ] as const)("is disabled in %s", (phase) => {
    expect(button(render(view([ada], 2, phase)), "Show join QR")).toContain('disabled=""');
  });

  it("opens no pop-up on the host screen", () => {
    expect(render(showing(view([ada], 2, "board")))).not.toContain("<dialog");
  });

  it("is gone at game over and once the session has ended", () => {
    for (const hidden of [view([ada], 2, "game_over"), { ...view([ada], 2, "board"), ended: true }]) {
      expect(render(hidden)).not.toContain("join QR");
    }
  });
});

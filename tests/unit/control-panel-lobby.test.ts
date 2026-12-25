import { readFileSync } from "node:fs";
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

const join = { url: "https://eureka.example/join?code=ABCDE", code: "ABCDE", qr: "<svg data-qr></svg>" };
const render = (initialView: HostView, info = join) =>
  renderToStaticMarkup(createElement(ControlPanel, { initialView, join: info }));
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

describe("Show join QR", () => {
  const popUp = (html: string) => html.match(/<dialog[\s\S]*<\/dialog>/)?.[0] ?? "";

  it.each(["lobby", "how_to_play", "board", "round_scoreboard"] as const)("is offered in %s", (phase) => {
    expect(render(view([ada], 2, phase))).toContain(">Show join QR</button>");
  });

  it("has a closed pop-up with the QR, link, code and a Close button", () => {
    const html = popUp(render(view([ada], 2, "board")));
    expect(html).not.toMatch(/<dialog[^>]* open/);
    expect(html).toContain("<svg data-qr></svg>");
    expect(html).toContain(`href="${join.url}"`);
    expect(html).toMatch(/>ABCDE<\/strong>/);
    // A dialog form closes the pop-up itself; Escape is built into a modal dialog.
    expect(html).toMatch(/<form method="dialog"><button type="submit"[^>]*>Close<\/button>/);
  });

  // No DOM here, so the click itself can't run: only a modal dialog closes on Escape.
  it("opens the pop-up as a modal", () => {
    expect(readFileSync("src/components/host/join-qr.tsx", "utf8")).toContain("onClick={() => dialog.current?.showModal()}");
  });

  it("wraps a very long join link", () => {
    const url = `https://${"eureka".repeat(40)}.example/join?code=ABCDE`;
    const html = popUp(render(view([ada], 2, "board"), { ...join, url }));
    expect(html).toMatch(new RegExp(`<p class="[^"]*break-all[^"]*"><a href="${url.replace("?", "\\?")}"`));
  });

  it("is gone at game over and once the session has ended", () => {
    for (const hidden of [view([ada], 2, "game_over"), { ...view([ada], 2, "board"), ended: true }]) {
      const html = render(hidden);
      expect(html).not.toContain("Show join QR");
      expect(popUp(html)).toBe("");
    }
  });
});

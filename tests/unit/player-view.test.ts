import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buzzPill, describeRank, playerScreen, PlayerView } from "@/components/player/player-view";
import type { Phase } from "@/lib/game/engine";
import { hashDeviceToken } from "@/lib/game/player-events";
import { loadPlayerState } from "@/lib/game/player-state";
import type { PublicView } from "@/lib/game/projection";
import { standings } from "@/lib/game/rules";
import { fakeClient } from "./fake-supabase";

vi.mock("server-only", () => ({}));

const view = (changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version: 1,
  phase: "board",
  round: 1,
  roundCount: 1,
  finalRoundEnabled: true,
  board: [],
  currentClue: null,
  buzz: null,
  lockedOutPlayerIds: [],
  players: [
    { id: "p1", name: "Ada", score: 400 },
    { id: "p2", name: "Bo", score: -200 },
  ],
  final: null,
  ...changes,
});

const finalOf = (eligibleIds: string[]): PublicView["final"] => ({
  category: "Rivers",
  players: view().players.map((p) => ({
    playerId: p.id,
    name: p.name,
    eligible: eligibleIds.includes(p.id),
    hasWagered: false,
    hasAnswered: false,
    result: null,
  })),
});

const show = (current: PublicView, playerId = "p1") =>
  renderToStaticMarkup(
    createElement(PlayerView, {
      view: current,
      playerId,
      gameTitle: "Party",
      buzzer: "BUZZER-SLOT",
      finalEntry: "FINAL-SLOT",
    }),
  );

describe("playerScreen", () => {
  const screens: Record<Phase, string> = {
    lobby: "waiting",
    how_to_play: "how_to_play",
    board: "round",
    clue: "round",
    buzzers_open: "round",
    buzz_won: "round",
    double_eureka_wager: "round",
    double_eureka_clue: "round",
    round_scoreboard: "round",
    final: "final",
    final_wagers: "final",
    final_wagers_locked: "final",
    final_clue: "final",
    final_answers_locked: "final",
    final_reveal: "final",
    game_over: "results",
  };

  it.each(Object.entries(screens))("maps %s to %s", (phase, screen) => {
    expect(playerScreen(phase as Phase, true)).toBe(screen);
    expect(playerScreen(phase as Phase, false)).toBe(screen === "final" ? "sitting_out" : screen);
  });
});

describe("describeRank", () => {
  const rank = (scores: number[], index: number) => {
    const table = standings(scores.map((score, i) => ({ id: `p${i}`, name: `P${i}`, score })));
    return describeRank(table, table.find((entry) => entry.playerId === `p${index}`)!);
  };

  it("places a single player first", () => {
    expect(rank([0], 0)).toBe("1st of 1");
  });

  it("shares a place on ties, including negative scores", () => {
    expect(rank([400, 400, -200, -200], 1)).toBe("Tied 1st of 4");
    expect(rank([400, 400, -200, -200], 3)).toBe("Tied 3rd of 4");
    expect(rank([400, -200], 1)).toBe("2nd of 2");
  });

  it("uses th for the teens", () => {
    const scores = Array.from({ length: 13 }, (_, i) => -i);
    expect(rank(scores, 10)).toBe("11th of 13");
    expect(rank(scores, 12)).toBe("13th of 13");
  });
});

describe("buzzPill", () => {
  it("names the buzzer state, pink when the player can act or has the floor", () => {
    expect(buzzPill(view({ phase: "clue" }), "p1")).toEqual({ tone: "quiet", label: "Buzzers closed" });
    expect(buzzPill(view({ phase: "buzzers_open" }), "p1")).toEqual({ tone: "live", label: "Buzzers open" });
    const won = view({ phase: "buzz_won", buzz: { playerId: "p1", name: "Ada" } });
    expect(buzzPill(won, "p1")).toEqual({ tone: "live", label: "You're up" });
    expect(buzzPill(won, "p2")).toEqual({ tone: "quiet", label: "Buzzed in" });
  });

  it("is absent outside a live clue", () => {
    for (const phase of ["board", "double_eureka_wager", "round_scoreboard", "final_wagers"] as Phase[]) {
      expect(buzzPill(view({ phase }), "p1")).toBeNull();
    }
  });
});

describe("PlayerView", () => {
  it("shows the buzzer status pill on round screens only", () => {
    expect(show(view({ phase: "buzzers_open" }))).toContain("Buzzers open");
    expect(show(view({ phase: "buzzers_open" }))).not.toContain("Buzzers are open.");
    expect(show(view({ phase: "board" }))).not.toContain("data-pill");
  });

  it("shows the waiting room and the rules before the first round", () => {
    expect(show(view({ phase: "lobby" }))).toContain("Waiting for host…");
    expect(show(view({ phase: "how_to_play" }))).toContain("How to play");
  });

  it("shows the player's own score, rank and the buzzer slot, but never the clue", () => {
    const html = show(
      view({ phase: "clue", currentClue: { clueId: "c", category: "Rivers", value: 200, text: "CLUE-TEXT" } }),
      "p2",
    );
    expect(html).toContain("-$200");
    expect(html).toContain("2nd of 2");
    expect(html).toContain("BUZZER-SLOT");
    expect(html).not.toContain("CLUE-TEXT");
  });

  it("gives finalists the Final Round slot and sits the others out", () => {
    const current = view({ phase: "final_wagers", final: finalOf(["p1"]) });
    expect(show(current, "p1")).toContain("FINAL-SLOT");
    expect(show(current, "p2")).toContain("sitting out this round");
    expect(show(current, "p2")).not.toContain("FINAL-SLOT");
  });

  it("keeps a finalist in when the reveal takes their score to 0", () => {
    const broke = view({
      phase: "final_reveal",
      players: [{ id: "p1", name: "Ada", score: 0 }],
      final: finalOf(["p1"]),
    });
    expect(show(broke)).not.toContain("sitting out");
  });

  it("shows the final score and place", () => {
    const html = show(view({ phase: "game_over" }));
    expect(html).toContain("Final score");
    expect(html).toContain("$400");
    expect(html).toContain("1st of 2");
  });

  it("tells a removed player", () => {
    expect(show(view(), "gone")).toContain("The host removed you from this game.");
  });
});

describe("loadPlayerState", () => {
  const SESSION = "00000000-0000-4000-8000-000000000001";
  const TOKEN = "t".repeat(43);
  const state = {
    phase: "board",
    round: 1,
    roundCount: 1,
    finalRoundEnabled: false,
    categories: [],
    clues: [{ id: "c", categoryId: "x", row: 0, value: 200, clueText: "T", answer: "SECRET", played: false }],
    players: [{ id: "p1", name: "Ada", score: 0, removed: false }],
    activeClueId: null,
    lockedOutPlayerIds: [],
    buzz: null,
  };
  const database = (player: unknown) =>
    fakeClient((query) =>
      query.table === "session_players"
        ? { data: player }
        : { data: { id: SESSION, game_id: "g", status: "in_progress", state, version: 2 } },
    );

  it("returns only the projection and the caller's own player ID", async () => {
    const { client, queries } = database({ id: "p1", display_name: "Ada" });
    const result = await loadPlayerState(SESSION, { admin: client, readCookie: () => TOKEN });
    expect(Object.keys(result!).sort()).toEqual(["playerId", "view"]);
    expect(result!.playerId).toBe("p1");
    expect(result!.view.players).toEqual([{ id: "p1", name: "Ada", score: 0 }]);
    const sent = JSON.stringify(result);
    expect(sent).not.toContain("SECRET");
    expect(sent).not.toContain(TOKEN);
    expect(sent).not.toContain(hashDeviceToken(TOKEN));
    expect(queries[0].calls).toContainEqual(["eq", "device_token_hash", hashDeviceToken(TOKEN)]);
  });

  it("is null without a matching player, and reads no game state", async () => {
    const { client, queries } = database(null);
    expect(await loadPlayerState(SESSION, { admin: client, readCookie: () => TOKEN })).toBeNull();
    expect(await loadPlayerState(SESSION, { admin: client, readCookie: () => undefined })).toBeNull();
    expect(queries.map((q) => q.table)).toEqual(["session_players"]);
  });
});

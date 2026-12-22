import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ControlFinalPanel } from "@/components/control-final-panel";
import { FinalRoundDisplay } from "@/components/final-round-display";
import { winnerLine, WinnerScreen } from "@/components/winner-screen";
import { finalRoster, revealRows } from "@/lib/game/control";
import { reduceGame, type GameState, type Phase } from "@/lib/game/engine";
import { endSession, runHostEvent } from "@/lib/game/host-events";
import { projectState } from "@/lib/game/projection";
import { loadPublicView } from "@/lib/game/public-view";
import type { SessionPatch, SessionRepo, StoredSession } from "@/lib/game/store";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));

const SESSION = "00000000-0000-4000-8000-000000000001";

const player = (id: string, score: number) => ({ id, name: id, score, removed: false });
const entry = (playerId: string, wager: number) => ({ playerId, wager, answer: null, correct: null });

/** Answers just locked: Cy is lowest, so is revealed first by default. */
const locked = (phase: Phase = "final_answers_locked"): GameState => ({
  gameId: "g",
  roundCount: 1,
  finalRoundEnabled: true,
  hasFinalClue: true,
  phase,
  round: 1,
  categories: [],
  clues: [],
  players: [player("Ada", 900), player("Bo", 500), player("Cy", 300)],
  activeClueId: null,
  lockedOutPlayerIds: [],
  buzz: null,
  doubleEureka: null,
  final: {
    entries: [entry("Ada", 100), entry("Bo", 500), entry("Cy", 300)],
    deadline: 1,
    revealOrder: ["Cy", "Bo", "Ada"],
  },
});

const rows = [
  { player_id: "Ada", answer: "SECRET-ADA" },
  { player_id: "Bo", answer: "SECRET-BO" },
];

function memory(initial: GameState) {
  const stored: StoredSession = {
    id: SESSION,
    gameId: "g",
    status: "in_progress",
    state: initial,
    version: 3,
    startedAt: null,
  };
  const patches: SessionPatch[] = [];
  const repo: SessionRepo = {
    load: async () => ({ ...stored }),
    save: async (_id, expected, patch) => {
      if (stored.version !== expected) return false;
      patches.push(patch);
      Object.assign(stored, patch);
      return true;
    },
  };
  const send = (event: object) =>
    runHostEvent(fakeClient(() => ({})).client, SESSION, event, stored.version, {
      repo,
      publish: async () => {},
    });
  return { repo, stored, patches, send };
}

const scores = (state: GameState) => state.players.map((p) => [p.id, p.score]);

describe("the host's reveal loop", () => {
  it("applies three wagers in the order the host chose", async () => {
    const { send, stored } = memory(locked());
    expect((await send({ type: "set_reveal_order", playerIds: ["Bo", "Cy", "Ada"] })).ok).toBe(true);

    for (const [playerId, correct] of [["Bo", true], ["Cy", false], ["Ada", true]] as const) {
      expect(await send({ type: "judge_final", playerId, correct })).toMatchObject({ reason: "rejected" });
      expect((await send({ type: "reveal_final", playerId })).ok).toBe(true);
      expect(stored.state.final?.revealedId).toBe(playerId);
      expect((await send({ type: "judge_final", playerId, correct })).ok).toBe(true);
    }

    expect(scores(stored.state)).toEqual([["Ada", 1000], ["Bo", 1000], ["Cy", 0]]);
    expect(stored.state.phase).toBe("game_over");
    expect(winnerLine(stored.state.players)).toBe("Co-winners: Ada and Bo");
  });

  it("locks the order once the first reveal starts", async () => {
    const { send, stored } = memory(locked());
    expect((await send({ type: "reveal_final", playerId: "Cy" })).ok).toBe(true);
    expect(await send({ type: "set_reveal_order", playerIds: ["Ada", "Bo", "Cy"] })).toMatchObject({
      ok: false,
      code: "wrong_phase",
    });
    expect(stored.state.final?.revealOrder).toEqual(["Cy", "Bo", "Ada"]);
  });

  it("moves on cleanly when the player on screen is removed", () => {
    const shown = reduceGame(locked(), { type: "reveal_final", playerId: "Cy" });
    if (!shown.ok) throw new Error(shown.error.message);
    const removed = reduceGame(shown.state, { type: "player_removed", playerId: "Cy" });
    if (!removed.ok) throw new Error(removed.error.message);
    expect(removed.state.final?.revealedId).toBeNull();
    expect(reduceGame(removed.state, { type: "reveal_final", playerId: "Bo" }).ok).toBe(true);
  });

  it("skips a player removed after answers lock", () => {
    const removed = reduceGame(locked(), { type: "player_removed", playerId: "Cy" });
    if (!removed.ok) throw new Error(removed.error.message);
    expect(removed.state.final?.revealOrder).toEqual(["Bo", "Ada"]);
    expect(revealRows(removed.state, rows).map((row) => row.id)).toEqual(["Bo", "Ada"]);
  });
});

describe("what the TV is sent", () => {
  const context = { sessionId: SESSION, version: 1, revealedAnswer: { playerId: "Bo", answer: "SECRET-BO" } };
  const revealing = (revealedId: string | null): GameState => {
    const state = locked("final_reveal");
    return { ...state, final: { ...state.final!, revealedId } };
  };

  it("has only the revealed player's answer and wager", () => {
    expect(projectState(revealing("Bo"), context).final?.reveal).toEqual({
      playerId: "Bo",
      name: "Bo",
      answer: "SECRET-BO",
      wager: 500,
      score: 500,
      result: null,
    });
  });

  it("has none before a reveal, or for another player's answer", () => {
    for (const state of [locked(), revealing(null)]) {
      const sent = JSON.stringify(projectState(state, context));
      expect(sent).not.toContain("SECRET");
      expect(sent).not.toContain("wager");
    }
    expect(JSON.stringify(projectState(revealing("Ada"), context))).not.toContain("SECRET");
    // The last revealed id stays in the state after the game ends.
    const over: GameState = { ...revealing("Bo"), phase: "game_over" };
    expect(projectState(over, context).final?.reveal).toBeUndefined();
  });

  it("reads one answer from the database, the revealed player's", async () => {
    const { client, queries } = fakeClient(({ table, calls }: Query) => {
      if (table === "live_sessions") {
        return { data: { id: SESSION, game_id: "g", status: "in_progress", state: revealing("Bo"), version: 3 } };
      }
      if (table === "game_final_rounds") return { data: { category: "Rivers", clue_text: "Longest" } };
      return calls[0][1] === "answer" ? { data: { answer: "Nile" } } : { data: [] };
    });
    const view = await loadPublicView(SESSION, client);
    expect(view?.final?.reveal?.answer).toBe("Nile");
    const answerQueries = queries.filter((q) => q.calls[0][1] === "answer");
    expect(answerQueries).toHaveLength(1);
    expect(answerQueries[0].calls).toContainEqual(["eq", "player_id", "Bo"]);
  });

  it("shows the answer escaped, then the wager, and a blank answer as such", () => {
    const show = (answer: string) =>
      renderToStaticMarkup(
        createElement(FinalRoundDisplay, {
          phase: "final_reveal",
          category: "Rivers",
          reveal: { playerId: "Bo", name: "Bo", answer, wager: 500, score: 0, result: "incorrect" },
        }),
      );
    const html = show("<img src=x>");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html.indexOf("&lt;img")).toBeLessThan(html.indexOf("Wager: $500"));
    expect(html).toContain("Wrong -$500");
    expect(show("")).toContain("No answer");
  });
});

describe("Control during the reveal", () => {
  const panel = (state: GameState) =>
    renderToStaticMarkup(
      createElement(ControlFinalPanel, {
        phase: state.phase,
        ...finalRoster(state, []),
        reveal: revealRows(state, rows),
        revealedId: state.final?.revealedId,
        category: "Rivers",
        clueText: "Longest river",
        answer: "Nile",
        deadline: null,
        serverNow: 0,
        pending: false,
        onSend: () => {},
      }),
    );

  it("lists the order with move buttons and offers the first reveal", () => {
    const html = panel(locked());
    expect(html).toContain('aria-label="Move Bo up"');
    expect(html).toContain("Reveal Cy");
    expect(html).not.toContain(">Right</button>");
  });

  it("offers Right and Wrong, and no reordering, once a player is on the TV", () => {
    const state = locked("final_reveal");
    const html = panel({ ...state, final: { ...state.final!, revealedId: "Cy" } });
    expect(html).toContain(">Right</button>");
    expect(html).toContain(">Wrong</button>");
    expect(html).not.toContain("Move ");
    expect(html).not.toContain("Reveal Cy");
  });
});

describe("winner screen", () => {
  it("names the winner and lists the standings", () => {
    const html = renderToStaticMarkup(createElement(WinnerScreen, { players: locked().players }));
    expect(html).toContain("Winner: Ada");
    expect(html).toContain("$300");
  });

  it("copes with no players", () => {
    expect(winnerLine([])).toBe("");
    expect(renderToStaticMarkup(createElement(WinnerScreen, { players: [] }))).toContain("No players yet.");
  });
});

describe("ending the session", () => {
  const end = (state: GameState, version = 3) => {
    const session = memory(state);
    const result = endSession(fakeClient(() => ({})).client, SESSION, version, {
      repo: session.repo,
      publish: async () => {},
      now: () => 0,
    });
    return { ...session, result };
  };

  it("marks a finished session ended, once", async () => {
    const run = end(locked("game_over"));
    expect(await run.result).toEqual({ ok: true, version: 4 });
    expect(run.patches[0]).toMatchObject({ status: "ended", endedAt: "1970-01-01T00:00:00.000Z" });
    const again = await endSession(fakeClient(() => ({})).client, SESSION, 4, { repo: run.repo });
    expect(again).toEqual({ ok: false, reason: "ended" });
  });

  it.each(["lobby", "buzzers_open", "final_clue", "final_reveal"] as const)(
    "ends a session from the %s phase without touching the state",
    async (phase) => {
      const state = locked(phase);
      const run = end(state);
      expect(await run.result).toEqual({ ok: true, version: 4 });
      expect(run.patches).toHaveLength(1);
      expect(run.patches[0]).toMatchObject({ status: "ended", state });
    },
  );

  it("refuses on a stale screen or for a session it cannot see", async () => {
    const stale = end(locked("game_over"), 2);
    expect(await stale.result).toEqual({ ok: false, reason: "stale" });
    expect(stale.patches).toEqual([]);
    const hidden = await endSession(fakeClient(() => ({ data: null })).client, SESSION, 3);
    expect(hidden).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses an invalid version or session id before reading anything", async () => {
    expect(await endSession(fakeClient(() => ({})).client, SESSION, "3")).toEqual({ ok: false, reason: "invalid" });
    expect(await endSession(fakeClient(() => ({})).client, 42, 3)).toEqual({ ok: false, reason: "not_found" });
  });

  it("writes ended_at with the status, on the open session only", async () => {
    const saved = fakeClient((query) =>
      query.op === "update" ? { data: [{ id: SESSION }] } : { data: { id: SESSION, state: locked("game_over"), version: 3 } },
    );
    await endSession(saved.client, SESSION, 3, { publish: async () => {} });
    const update = saved.queries.find((q) => q.op === "update");
    expect(update?.calls[0][1]).toMatchObject({ status: "ended", ended_at: expect.any(String), version: 4 });
    expect(update?.calls).toContainEqual(["is", "ended_at", null]);
  });
});

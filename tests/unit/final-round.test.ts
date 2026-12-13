import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ControlFinalPanel } from "@/components/control-final-panel";
import { FinalRoundDisplay } from "@/components/final-round-display";
import { countdownNotes, playCountdownMusic } from "@/lib/final-music";
import { finalRoster, needsReload } from "@/lib/game/control";
import { secondsLeft } from "@/lib/game/countdown";
import { reduceGame, type GameState, type Phase } from "@/lib/game/engine";
import { runHostEvent } from "@/lib/game/host-events";
import { projectState } from "@/lib/game/projection";
import { loadPublicView } from "@/lib/game/public-view";
import type { SessionRepo, StoredSession } from "@/lib/game/store";
import { onSoundUnlocked, unlockSound } from "@/lib/sound";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));

const SESSION = "00000000-0000-4000-8000-000000000001";
const NOW = 1_000_000;

const player = (id: string, score: number) => ({ id, name: id, score, removed: false });
const entry = (playerId: string) => ({ playerId, wager: null, answer: null, correct: null });

const state = (phase: Phase, deadline: number | null = null): GameState => ({
  gameId: "g",
  roundCount: 1,
  finalRoundEnabled: true,
  hasFinalClue: true,
  phase,
  round: 1,
  categories: [],
  clues: [],
  players: [player("Ada", 500), player("Bo", 300), player("Cy", 0)],
  activeClueId: null,
  lockedOutPlayerIds: [],
  buzz: null,
  doubleEureka: null,
  final: { entries: [entry("Ada"), entry("Bo")], deadline, revealOrder: [] },
});

function memory(initial: GameState) {
  const stored: StoredSession = {
    id: SESSION,
    gameId: "g",
    status: "in_progress",
    state: initial,
    version: 3,
    startedAt: null,
  };
  const repo: SessionRepo = {
    load: async () => ({ ...stored }),
    save: async (_id, expected, patch) => {
      if (stored.version !== expected) return false;
      Object.assign(stored, patch);
      return true;
    },
  };
  return { repo, stored };
}

function host(initial: GameState, event: object, { clue = "Longest river", version = 3 } = {}) {
  const { repo, stored } = memory(initial);
  const db = fakeClient(({ table }: Query) =>
    table === "game_final_rounds" ? { data: { clue_text: clue } } : { data: [{ player_id: "Ada", wager: 200 }] },
  );
  const result = runHostEvent(db.client, SESSION, event, version, {
    repo,
    publish: async () => {},
    now: () => NOW,
  });
  return { result, stored, queries: db.queries };
}

const upserts = (queries: Query[]) =>
  queries.flatMap((query) =>
    query.calls.filter(([method]) => method === "upsert").map(([, rows, options]) => ({ rows, options })),
  );

describe("host Final Round steps", () => {
  it("opens wagers, then gives everyone without one a wager of 0 on lock", async () => {
    const opened = host(state("final"), { type: "open_final_wagers" });
    expect((await opened.result).ok).toBe(true);
    expect(opened.stored.state.phase).toBe("final_wagers");

    const locked = host(state("final_wagers"), { type: "lock_final_wagers" });
    expect((await locked.result).ok).toBe(true);
    expect(locked.stored.state.phase).toBe("final_wagers_locked");
    expect(upserts(locked.queries)).toEqual([
      {
        rows: [
          { session_id: SESSION, player_id: "Ada", wager: 0 },
          { session_id: SESSION, player_id: "Bo", wager: 0 },
        ],
        options: { onConflict: "session_id,player_id", ignoreDuplicates: true },
      },
    ]);
  });

  it("stamps the deadline and wagers on the server, ignoring the client's", async () => {
    const shown = host(state("final_wagers_locked"), {
      type: "show_final_clue",
      deadline: 9e15,
      wagers: { Ada: 9999 },
    });
    expect((await shown.result).ok).toBe(true);
    expect(shown.stored.state.final?.deadline).toBe(NOW + 60_000);
    expect(shown.stored.state.final?.entries.map((e) => e.wager)).toEqual([200, null]);
  });

  it("refuses to show an empty clue, or to show one out of turn, without writing", async () => {
    const empty = host(state("final_wagers_locked"), { type: "show_final_clue" }, { clue: "  " });
    expect(await empty.result).toMatchObject({ ok: false, reason: "rejected" });
    const early = host(state("final_wagers"), { type: "show_final_clue" });
    expect(await early.result).toMatchObject({ ok: false, reason: "rejected" });
    const stale = host(state("final_wagers_locked"), { type: "show_final_clue" }, { version: 2 });
    expect(await stale.result).toEqual({ ok: false, reason: "stale" });
    for (const run of [empty, early, stale]) expect(upserts(run.queries)).toEqual([]);
  });

  it("locks answers only once the deadline has passed", async () => {
    const early = host(state("final_clue", NOW + 1), { type: "lock_final_answers" });
    expect(await early.result).toMatchObject({ ok: false, message: "The countdown is still running." });
    const due = host(state("final_clue", NOW), { type: "lock_final_answers" });
    expect((await due.result).ok).toBe(true);
    expect(due.stored.state.phase).toBe("final_answers_locked");
  });

  it("skips to game over when the only player is at $0", () => {
    const start: GameState = { ...state("board"), players: [player("Ada", 0)], final: null };
    const next = reduceGame(start, { type: "advance_round", force: true });
    expect(next.ok && next.state.phase).toBe("game_over");
  });
});

describe("public view of the Final Round", () => {
  const context = { sessionId: SESSION, version: 1, finalCategory: "Rivers", finalClue: "Longest river", now: NOW };

  it("holds the clue and deadline only from the countdown on", () => {
    for (const phase of ["final", "final_wagers", "final_wagers_locked"] as const) {
      expect(JSON.stringify(projectState(state(phase, NOW + 5000), context))).not.toContain("Longest");
    }
    expect(projectState(state("final_clue", NOW + 5000), context).final).toMatchObject({
      clue: "Longest river",
      deadline: NOW + 5000,
      serverNow: NOW,
    });
  });
});

describe("loading the public view", () => {
  it("reads the clue for the TV once the countdown has started", async () => {
    const stored = state("final_clue", NOW + 5000);
    const { client, queries } = fakeClient(({ table }: Query) => {
      if (table === "live_sessions") {
        return { data: { id: SESSION, game_id: "g", status: "in_progress", state: stored, version: 3 } };
      }
      return table === "game_final_rounds" ? { data: { category: "Rivers", clue_text: "Longest river" } } : { data: [] };
    });
    const view = await loadPublicView(SESSION, client);
    expect(view?.final).toMatchObject({ clue: "Longest river", deadline: NOW + 5000 });
    const columns = queries.find((q) => q.table === "game_final_rounds")?.calls[0];
    expect(columns).toEqual(["select", "category, clue_text"]);
  });
});

describe("countdown", () => {
  it("works out the time left from the server deadline", () => {
    expect(secondsLeft(NOW + 60_000, NOW)).toBe(60);
    expect(secondsLeft(NOW + 12_001, NOW)).toBe(13);
    expect(secondsLeft(NOW - 1, NOW)).toBe(0);
    expect(secondsLeft(NOW + 90_000, NOW)).toBe(60);
  });

  it("has music for the whole minute and no longer", () => {
    const notes = countdownNotes();
    expect(Math.min(...notes.map((note) => note.at))).toBe(0);
    expect(Math.max(...notes.map((note) => note.at + note.length))).toBeLessThanOrEqual(60);
  });

  it("picks the music up where a reloaded TV is", () => {
    const starts: number[] = [];
    const tone = { connect: () => {}, stop: () => {}, start: (at: number) => starts.push(at), frequency: {} };
    const gain = {
      connect: () => {},
      disconnect: vi.fn(),
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
    };
    const context = { currentTime: 100, destination: {}, createOscillator: () => tone, createGain: () => gain };
    const stop = playCountdownMusic(context as unknown as AudioContext, 20);
    expect(starts).toHaveLength(countdownNotes().filter((note) => note.at >= 40).length);
    expect(Math.min(...starts)).toBe(100);
    stop();
    expect(gain.disconnect).toHaveBeenCalled();
  });

  it("tells a listener when sound is enabled, until it stops listening", () => {
    const listener = vi.fn();
    const stop = onSoundUnlocked(listener);
    const node = { connect: () => {}, start: () => {}, stop: () => {}, frequency: {}, gain: {} };
    const context = { resume: async () => {}, createOscillator: () => node, createGain: () => node, currentTime: 0 };
    unlockSound(() => context as unknown as AudioContext);
    stop();
    unlockSound();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("shows a reloaded TV the remaining time", () => {
    const html = renderToStaticMarkup(
      createElement(FinalRoundDisplay, {
        phase: "final_clue",
        category: "Rivers",
        clue: "Longest river",
        deadline: NOW + 23_000,
        serverNow: NOW,
      }),
    );
    expect(html).toContain(">23</p>");
  });
});

describe("Control in the Final Round", () => {
  const rows = [{ player_id: "Ada", wager: 4321, submitted_at: null }];

  it("separates finalists from those sitting out", () => {
    expect(finalRoster(state("final_wagers"), rows)).toEqual({
      finalists: [
        { id: "Ada", name: "Ada", hasWagered: true, hasAnswered: false },
        { id: "Bo", name: "Bo", hasWagered: false, hasAnswered: false },
      ],
      sittingOut: [{ id: "Cy", name: "Cy" }],
    });
  });

  it("shows who has wagered, never how much", () => {
    const html = renderToStaticMarkup(
      createElement(ControlFinalPanel, {
        phase: "final_wagers",
        ...finalRoster(state("final_wagers"), rows),
        category: "Rivers",
        clueText: "Longest river",
        answer: "Nile",
        deadline: null,
        serverNow: NOW,
        pending: false,
        onSend: () => {},
      }),
    );
    expect(html).toContain("Sitting out");
    expect(html).toContain("Force lock wagers");
    expect(html).not.toContain("4321");
    expect(html).not.toContain("Nile");
  });

  it("reloads on a same-version signal only during the Final Round", () => {
    const view = (phase: Phase) => ({ version: 3, state: { phase } });
    expect(needsReload({ version: 3 }, view("final_wagers"))).toBe(true);
    expect(needsReload({ version: 3 }, view("board"))).toBe(false);
    expect(needsReload({ version: 2 }, view("final_wagers"))).toBe(false);
    expect(needsReload({ version: 4 }, view("board"))).toBe(true);
  });
});

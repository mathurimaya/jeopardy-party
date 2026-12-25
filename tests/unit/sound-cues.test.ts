import { describe, expect, it } from "vitest";
import { soundCues } from "@/lib/game/sound-cues";
import type { PublicView } from "@/lib/game/projection";
import { EFFECTS } from "@/lib/sound-effects";

const clue = { clueId: "c1", category: "Trees", value: 400, text: "This tree sheds its needles" };
const ana = { id: "p1", name: "Ana", score: 0 };
const ben = { id: "p2", name: "Ben", score: 200 };

const view = (version: number, changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version,
  phase: "board",
  round: 1,
  roundCount: 2,
  finalRoundEnabled: true,
  board: [],
  currentClue: null,
  buzz: null,
  lockedOutPlayerIds: [],
  players: [ana, ben],
  final: null,
  ...changes,
});
const open = (version: number, changes: Partial<PublicView> = {}) =>
  view(version, { phase: "buzzers_open", currentClue: clue, ...changes });
const answering = (version: number, changes: Partial<PublicView> = {}) =>
  open(version, { phase: "buzz_won", buzz: { playerId: "p1", name: "Ana" }, ...changes });
const withScore = (playerId: string, score: number) =>
  [ana, ben].map((p) => (p.id === playerId ? { ...p, score } : p));

describe("soundCues", () => {
  it("plays buzz when a player buzzes in", () => {
    expect(soundCues(open(2), answering(3))).toEqual(["buzz"]);
  });

  it("plays incorrect when the buzzed player is locked out", () => {
    const next = open(4, { lockedOutPlayerIds: ["p1"], players: withScore("p1", -400) });
    expect(soundCues(answering(3), next)).toEqual(["incorrect"]);
  });

  it("plays incorrect from the lockout alone, even if the score cannot be compared", () => {
    expect(soundCues(answering(3), open(4, { lockedOutPlayerIds: ["p1"] }))).toEqual(["incorrect"]);
  });

  it("plays incorrect when the last player misses and the clue closes", () => {
    const next = view(4, { players: withScore("p1", -400) });
    expect(soundCues(answering(3), next)).toEqual(["incorrect"]);
  });

  it("stays silent when the buzzed player's score rises (a correct answer)", () => {
    const next = view(4, { players: withScore("p1", 400) });
    expect(soundCues(answering(3), next)).toEqual([]);
  });

  it("stays silent when the last clue is answered correctly", () => {
    const next = view(4, { phase: "round_scoreboard", players: withScore("p1", 400) });
    expect(soundCues(answering(3), next)).toEqual([]);
  });

  it("plays only the winner fanfare when a correct answer ends the game", () => {
    const next = view(4, { phase: "game_over", players: withScore("p1", 400) });
    expect(soundCues(answering(3), next)).toEqual(["winner"]);
  });

  it("plays winner when the game ends", () => {
    expect(soundCues(view(5), view(6, { phase: "game_over" }))).toEqual(["winner"]);
  });

  it("does not repeat winner on later updates of the finished game", () => {
    expect(soundCues(view(6, { phase: "game_over" }), view(7, { phase: "game_over" }))).toEqual([]);
  });

  it("plays only incorrect for a Double Eureka! clue with no buzz", () => {
    const asked = view(3, {
      phase: "double_eureka_clue",
      currentClue: clue,
      doubleEureka: { playerId: "p2", maxWager: 200 },
    });
    expect(soundCues(asked, view(4, { players: withScore("p2", 400) }))).toEqual([]);
    expect(soundCues(asked, view(4, { players: withScore("p2", 0) }))).toEqual(["incorrect"]);
  });

  it("stays silent while a Double Eureka! clue is still being answered", () => {
    const asked = view(3, {
      phase: "double_eureka_clue",
      currentClue: clue,
      doubleEureka: { playerId: "p2", maxWager: 200 },
    });
    const next = { ...asked, version: 4, players: withScore("p2", 500) };
    expect(soundCues(asked, next)).toEqual([]);
  });

  it("stays silent when the host adjusts the buzzed player's score mid-answer", () => {
    expect(soundCues(answering(3), answering(4, { players: withScore("p1", 100) }))).toEqual([]);
  });

  it("stays silent when the host adjusts a score on the scoreboard", () => {
    const board = view(3, { phase: "round_scoreboard" });
    expect(soundCues(board, { ...board, version: 4, players: withScore("p1", 600) })).toEqual([]);
  });

  it("stays silent when the clue is skipped with no score change", () => {
    expect(soundCues(answering(3), view(4))).toEqual([]);
  });

  it("returns nothing for the first view or a missing view", () => {
    expect(soundCues(null, answering(3))).toEqual([]);
    expect(soundCues(answering(3), null)).toEqual([]);
    expect(soundCues(null, null)).toEqual([]);
  });

  it("returns nothing after a resync, even when the views differ", () => {
    expect(soundCues(open(2), answering(3), true)).toEqual([]);
  });

  it("returns nothing when a version was skipped or the session differs", () => {
    expect(soundCues(open(2), answering(5))).toEqual([]);
    expect(soundCues(open(2), answering(3, { sessionId: "other" }))).toEqual([]);
  });

  it("only returns effects the sound module can play", () => {
    const cues = soundCues(open(2), answering(3));
    expect(cues.every((cue) => EFFECTS.includes(cue))).toBe(true);
  });
});

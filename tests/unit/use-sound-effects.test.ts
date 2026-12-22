import { describe, expect, it, vi } from "vitest";
import type { PublicView } from "@/lib/game/projection";
import { playViewEffects } from "@/lib/game/use-sound-effects";

const view = (version: number, changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version,
  phase: "buzzers_open",
  round: 1,
  roundCount: 2,
  finalRoundEnabled: true,
  board: [],
  currentClue: { clueId: "c1", category: "Trees", value: 400, text: "A clue" },
  buzz: null,
  lockedOutPlayerIds: [],
  players: [{ id: "p1", name: "Ana", score: 0 }],
  final: null,
  ...changes,
});
const buzzed = view(2, { phase: "buzz_won", buzz: { playerId: "p1", name: "Ana" } });
const context = {} as AudioContext;

describe("playViewEffects", () => {
  it("plays the cue for a live change when sound is enabled", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, false, context, play);
    expect(play).toHaveBeenCalledExactlyOnceWith(context, "buzz");
  });

  it("plays nothing before sound is enabled", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, false, null, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays nothing for a reload or resync", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, true, context, play);
    playViewEffects(null, buzzed, false, context, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays nothing when a version was skipped (rapid events)", () => {
    const play = vi.fn();
    playViewEffects(view(1), { ...buzzed, version: 4 }, false, context, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays each cue and survives an effect that throws", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const play = vi.fn(() => {
      throw new Error("audio failed");
    });
    expect(() => playViewEffects(view(1), buzzed, false, context, play)).not.toThrow();
    expect(play).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("plays the winner fanfare when the game ends", () => {
    const play = vi.fn();
    const over = view(3, { phase: "game_over", currentClue: null });
    playViewEffects(view(2, { phase: "final_reveal", currentClue: null }), over, false, context, play);
    expect(play).toHaveBeenCalledExactlyOnceWith(context, "winner");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Board } from "@/components/board";
import { ControlScoresPanel } from "@/components/control-scores-panel";
import { DisplayView } from "@/components/display-view";
import { SoundGate } from "@/components/sound-gate";
import type { PublicCategory, PublicView } from "@/lib/game/projection";
import { attachFullscreenKey, handleFullscreenKey, type FullscreenKeyEvent } from "@/lib/fullscreen-key";
import { getSoundContext, unlockSound } from "@/lib/sound";

const join = { url: "https://example.test/join?code=ABCDE", code: "ABCDE", qr: "<svg data-qr></svg>" };

const category = (index: number, title = `Category ${index}`, played = false): PublicCategory => ({
  id: `cat-${index}`,
  title,
  cells: [0, 1, 2, 3, 4].map((row) => ({
    clueId: `cat-${index}-${row}`,
    row,
    value: (row + 1) * 200,
    played: played && row === 0,
  })),
});

const view = (changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version: 1,
  phase: "lobby",
  round: 1,
  roundCount: 2,
  finalRoundEnabled: true,
  board: [],
  currentClue: null,
  buzz: null,
  lockedOutPlayerIds: [],
  players: [],
  final: null,
  ...changes,
});

const player = (index: number) => ({ id: `p${index}`, name: `Player ${index}`, score: 0 });

const show = (current: PublicView | null, gameName = "Christmas Party") =>
  renderToStaticMarkup(createElement(DisplayView, { view: current, gameName, join }));

/** The text a viewer sees: without tags and screen-reader-only parts. */
const visible = (html: string) =>
  html.replace(/<span class="sr-only">.*?<\/span>/g, "").replace(/<[^>]*>/g, " ");

describe("Board", () => {
  it("leaves played cells blank and keeps the others", () => {
    const html = renderToStaticMarkup(createElement(Board, { categories: [category(0, "Trees", true)] }));
    expect(visible(html)).not.toMatch(/\$200(?!,)/);
    expect(visible(html)).toContain("$400");
    expect(html).toContain("$200 played");
  });

  it("disables a played cell in the host's picker and leaves it blank", () => {
    const html = renderToStaticMarkup(
      createElement(Board, { categories: [category(0, "Trees", true)], onSelect: () => {} }),
    );
    expect(html).toContain('aria-label="Trees for $200, played"');
    expect(visible(html)).not.toMatch(/\$200(?!,)/);
    expect(html.match(/disabled=""/g)).toHaveLength(1);
  });

  it("renders long and empty titles", () => {
    const long = "x".repeat(100);
    const html = renderToStaticMarkup(
      createElement(Board, { categories: [category(0, long), category(1, "")], size: "tv" }),
    );
    expect(html).toContain(long);
    expect(html.match(/<h3/g)).toHaveLength(2);
    // The classes that wrap an unbroken title and keep the rows level.
    expect(html).toContain("[overflow-wrap:anywhere]");
    expect(html).toContain("grid-rows-subgrid");
    expect(html).toContain("min-w-0");
  });
});

describe("Display screens", () => {
  it("shows the join details while connecting", () => {
    const html = show(null);
    expect(html).toContain("Connecting");
    expect(html).toContain("data-qr");
    expect(html).toContain("ABCDE");
  });

  it.each([1, 10])("lists %i player(s) in the lobby", (count) => {
    const players = Array.from({ length: count }, (_, index) => player(index + 1));
    const html = show(view({ players }));
    expect(html).toContain("Christmas Party");
    expect(html).toContain('data-logo="tv-lobby"');
    expect(html).toContain("ABCDE");
    expect(html).toContain(`Players (${count})`);
    expect(html.match(/<li/g)).toHaveLength(count);
  });

  it("keeps the logo, a very long title and the join code in the lobby", () => {
    const longName = "The Extraordinarily Long Annual Office Holiday Trivia Showdown ".repeat(4).trim();
    const html = show(view({ players: [] }), longName);
    expect(html).toContain('data-logo="tv-lobby"');
    expect(html).toContain(longName);
    expect(html).toContain("ABCDE");
    expect(html).toContain("[overflow-wrap:anywhere]");
  });

  it("escapes player names", () => {
    const html = show(view({ players: [{ id: "p1", name: "<img src=x>", score: 0 }] }));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("how to play covers buzzing, Double Eureka! and the Final Round, and hides the last when disabled", () => {
    const withFinal = show(view({ phase: "how_to_play", finalRoundEnabled: true }));
    expect(withFinal).toContain("tap BUZZ");
    expect(withFinal).toContain("Double Eureka!");
    expect(withFinal).toContain("Final Round");
    expect(withFinal.match(/<li/g)).toHaveLength(6);
    const without = show(view({ phase: "how_to_play", finalRoundEnabled: false }));
    expect(without).not.toContain("Final Round");
    expect(without.match(/<li/g)).toHaveLength(5);
  });

  it("shows how to play, then the board with six categories", () => {
    expect(show(view({ phase: "how_to_play" }))).toContain("How to play");
    const board = show(view({ phase: "board", board: [0, 1, 2, 3, 4, 5].map((i) => category(i)) }));
    expect(board.match(/<h3/g)).toHaveLength(6);
    // The TV shows bare values ("1000"), as in game-board.png; the round sits top right.
    expect(board).toContain(">1000<");
    expect(board).not.toContain("$1,000");
    expect(board).toContain("Round 1");
    expect(board).not.toContain("ABCDE");
  });

  it.each(["round_scoreboard", "game_over"] as const)("shows sorted scores in %s", (phase) => {
    const players = [
      { id: "a", name: "Ada", score: -400 },
      { id: "b", name: "Bo", score: 1200 },
      { id: "c", name: "Cy", score: 0 },
    ];
    const text = visible(show(view({ phase, players, board: [category(0, "Trees")] })));
    expect(text).not.toContain("Trees");
    expect(text).toContain("-$400");
    expect(text).toContain("$1,200");
    expect(text.indexOf("Bo")).toBeLessThan(text.indexOf("Cy"));
    expect(text.indexOf("Cy")).toBeLessThan(text.indexOf("Ada"));
  });

  it("gives players tied at 0 the same place, in the order they joined", () => {
    const players = [1, 2, 3].map(player);
    const html = show(view({ phase: "round_scoreboard", players }));
    expect(html.match(/<span class="text-muted">1<\/span>/g)).toHaveLength(3);
    expect(html.indexOf("Player 1")).toBeLessThan(html.indexOf("Player 3"));
  });

  it("does not fall back to the lobby in later phases", () => {
    expect(show(view({ phase: "game_over" }))).toContain("Game over");
    expect(show(view({ phase: "final", final: { category: "Trees", players: [] } }))).toContain("Final Round");
  });
});

describe("Host scores panel", () => {
  it("lists every player with a score, and one Adjust row that stays idle until a player and an amount are chosen", () => {
    const html = renderToStaticMarkup(
      createElement(ControlScoresPanel, {
        players: [{ id: "a", name: "Ada", score: -400 }, player(2)],
        lockedOutPlayerIds: [],
        pending: false,
        onAdjust: async () => true,
        onRemove: () => {},
      }),
    );
    expect(html).toContain("-$400");
    expect(html).toContain("Player 2");
    // host-control.png: one Adjust row with a player picker, not controls on every row.
    expect(html).toContain("Pick a player");
    expect(html.match(/<option value="[^"]+">/g)).toHaveLength(2);
    expect(html.match(/aria-label="Amount/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Subtract from the player&#x27;s score"');
    // Set, Add, Subtract and Remove all wait for a player (and an amount).
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(4);
  });
});

describe("Sound unlock", () => {
  it("shows nothing until the browser is found to block audio", () => {
    expect(renderToStaticMarkup(createElement(SoundGate))).toBe("");
  });

  it("returns false when the browser cannot play sound", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      unlockSound(() => {
        throw new Error("no audio");
      }),
    ).toBe(false);
    log.mockRestore();
  });

  it("resumes one shared context and plays a beep", () => {
    const tone = { frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const fake = {
      currentTime: 0,
      destination: {},
      resume: vi.fn(() => Promise.resolve()),
      createOscillator: () => tone,
      createGain: () => ({ gain: { value: 0 }, connect: vi.fn() }),
    };
    const create = vi.fn(() => fake as unknown as AudioContext);

    expect(unlockSound(create)).toBe(true);
    expect(unlockSound(create)).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect(fake.resume).toHaveBeenCalled();
    expect(tone.start).toHaveBeenCalledTimes(2);
    expect(getSoundContext()).toBe(fake);
  });
});

describe("fullscreen key", () => {
  const press = (changes: Partial<FullscreenKeyEvent> = {}): FullscreenKeyEvent => ({
    key: "f",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    target: { tagName: "BODY" },
    ...changes,
  });
  const fakeDoc = (fullscreen = false) => {
    const request = vi.fn(() => Promise.resolve());
    const exit = vi.fn(() => Promise.resolve());
    return {
      request,
      exit,
      doc: {
        fullscreenElement: fullscreen ? {} : null,
        exitFullscreen: exit,
        documentElement: { requestFullscreen: request },
      },
    };
  };

  it("fullscreen: F enters when not fullscreen", () => {
    const { doc, request, exit } = fakeDoc(false);
    expect(handleFullscreenKey(press(), doc)).toBe(true);
    expect(handleFullscreenKey(press({ key: "F" }), doc)).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    expect(exit).not.toHaveBeenCalled();

    const { doc: d2 } = fakeDoc();
    const target = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const stop = attachFullscreenKey(target, d2);
    expect(target.addEventListener).toHaveBeenCalledWith("keydown", expect.any(Function));
    stop();
    expect(target.removeEventListener).toHaveBeenCalledWith(
      "keydown",
      target.addEventListener.mock.calls[0][1],
    );
  });

  it("fullscreen: F exits when fullscreen", () => {
    const { doc, request, exit } = fakeDoc(true);
    expect(handleFullscreenKey(press(), doc)).toBe(true);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalled();
  });

  it("fullscreen: ignores F in inputs", () => {
    const { doc, request } = fakeDoc(false);
    for (const target of [{ tagName: "INPUT" }, { tagName: "TEXTAREA" }, { tagName: "DIV", isContentEditable: true }]) {
      expect(handleFullscreenKey(press({ target }), doc)).toBe(false);
    }
    expect(handleFullscreenKey(press({ ctrlKey: true }), doc)).toBe(false);
    expect(handleFullscreenKey(press({ metaKey: true }), doc)).toBe(false);
    expect(handleFullscreenKey(press({ shiftKey: true, key: "F" }), doc)).toBe(false);
    expect(handleFullscreenKey(press({ key: "g" }), doc)).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it("fullscreen: no-op without API", async () => {
    expect(handleFullscreenKey(press(), { documentElement: {} })).toBe(false);
    const rejecting = {
      documentElement: { requestFullscreen: () => Promise.reject(new Error("denied")) },
    };
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    expect(handleFullscreenKey(press(), rejecting)).toBe(true);
    const throwing = {
      documentElement: {
        requestFullscreen: () => {
          throw new Error("nope");
        },
      },
    };
    expect(handleFullscreenKey(press(), throwing)).toBe(false);
    await new Promise((r) => setTimeout(r, 10));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("Back to the lobby on the TV", () => {
  it("shows the join code and players again after How to play", () => {
    const players = [player(1), player(2)];
    expect(visible(show(view({ phase: "how_to_play", players })))).not.toContain(join.code);
    const lobby = visible(show(view({ version: 3, phase: "lobby", players })));
    expect(lobby).toContain(join.code);
    expect(lobby).toContain("Player 1");
    expect(lobby).toContain("Player 2");
  });
});

describe("join QR on the TV", () => {
  const overlay = (changes: Partial<PublicView>) => show(view(changes));

  it.each(["how_to_play", "board", "round_scoreboard"] as const)("covers the %s screen while shown", (phase) => {
    const html = overlay({ phase, showJoinQr: true });
    expect(html).toContain("data-join-overlay");
    expect(html).toContain("<svg data-qr></svg>");
    expect(visible(html)).toContain("example.test/join");
    expect(visible(html)).toContain("ABCDE");
  });

  it("is absent when the flag is off or missing, and never over the Final Round or winner", () => {
    for (const changes of [
      { phase: "board" },
      { phase: "board", showJoinQr: false },
      { phase: "clue", showJoinQr: true },
      { phase: "game_over", showJoinQr: true },
      { phase: "final", showJoinQr: true, final: { category: "Trees", players: [] as never[] } },
    ] as const) {
      expect(overlay(changes)).not.toContain("data-join-overlay");
    }
  });
});

import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ClueReveal } from "@/components/clue-reveal";
import { DisplayView } from "@/components/display-view";
import type { PublicView } from "@/lib/game/projection";
import { NO_REVEAL, trackReveal, type RevealTracking } from "@/lib/game/reveal";

const join = { url: "https://example.test/join?code=ABCDE", code: "ABCDE", qr: "<svg></svg>" };
const clue = { clueId: "c1", category: "Trees", value: 400, text: "This tree sheds its needles" };

const view = (changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version: 1,
  phase: "board",
  round: 1,
  roundCount: 2,
  finalRoundEnabled: true,
  board: [{ id: "cat", title: "Trees", cells: [{ clueId: "c1", row: 1, value: 400, played: false }] }],
  currentClue: null,
  buzz: null,
  lockedOutPlayerIds: [],
  players: [],
  final: null,
  ...changes,
});
const onClue = (phase: PublicView["phase"], changes: Partial<PublicView> = {}) =>
  view({ phase, currentClue: clue, ...changes });

const show = (current: PublicView) =>
  renderToStaticMarkup(createElement(DisplayView, { view: current, gameName: "Party", join }));

const reveal = (changes: Partial<ComponentProps<typeof ClueReveal>> = {}) =>
  renderToStaticMarkup(
    createElement(ClueReveal, { ...clue, buzzers: "closed", winner: null, animate: false, ...changes }),
  );

/** The animated clue id after each view in turn, one version apart. */
const animated = (views: (PublicView | null)[]) => {
  let tracking: RevealTracking = NO_REVEAL;
  return views.map(
    (next, index) =>
      (tracking = trackReveal(tracking, next && { ...next, version: index + 1 })).animatedClueId,
  );
};

describe("ClueReveal", () => {
  it("shows the category, value and clue text", () => {
    const html = reveal();
    expect(html).toContain("Trees");
    expect(html).toContain(">400<");
    expect(html).toContain(clue.text);
  });

  it("has no answer prop", () => {
    const props: ComponentProps<typeof ClueReveal> = {
      ...clue,
      buzzers: "closed",
      winner: null,
      animate: false,
      // @ts-expect-error there is nowhere to pass an answer in
      answer: "Larch",
    };
    expect(renderToStaticMarkup(createElement(ClueReveal, props))).not.toContain("Larch");
  });

  it("escapes clue text and player names", () => {
    const html = reveal({ text: "<img src=x>", buzzers: "won", winner: "<b>Bo</b>" });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;img");
  });

  it("tells closed, open and won buzzers apart", () => {
    expect(reveal()).toContain("Buzzers closed");
    expect(reveal()).not.toContain("bg-berry-lipstick");
    expect(reveal({ buzzers: "open" })).toContain("Buzzers open");
    expect(reveal({ buzzers: "open" })).toContain("bg-berry-lipstick");
    expect(reveal({ buzzers: "won", winner: "Ada" })).toContain("Ada buzzed in!");
    expect(reveal({ buzzers: "double" })).toContain("Double Eureka!");
  });

  it("animates only when asked, with a fade for reduced motion", () => {
    expect(reveal()).not.toContain("animate-clue");
    const html = reveal({ animate: true });
    expect(html).toContain("motion-safe:animate-clue-zoom");
    expect(html).toContain("motion-reduce:animate-clue-fade");
  });

  it("shrinks the banner for a long winner name", () => {
    expect(reveal({ buzzers: "won", winner: "Ada" })).toContain("text-tv-label");
    expect(reveal({ buzzers: "won", winner: "A".repeat(40) })).toContain("text-[min(1.8vw,3.3vh)]");
  });

  it("shrinks a 500-character clue and lets it wrap", () => {
    const text = "x".repeat(500);
    const html = reveal({ text });
    expect(html).toContain(text);
    expect(html).toContain("text-[min(2.8vw,4.8vh)]");
    expect(html).toContain("[overflow-wrap:anywhere]");
  });
});

describe("Display clue transitions", () => {
  it("goes board, clue, buzz won, board", () => {
    expect(show(view())).not.toContain(clue.text);
    expect(show(onClue("clue"))).toContain(clue.text);
    expect(show(onClue("buzz_won", { buzz: { playerId: "p", name: "Ada" } }))).toContain("Ada buzzed in!");
    const played = view();
    played.board[0].cells[0].played = true;
    expect(show(played)).not.toContain(clue.text);
    expect(show(played)).toContain("$400 played");
  });

  it("keeps the board and its cell under the clue, to zoom from", () => {
    const html = show(onClue("buzzers_open"));
    expect(html).toContain('data-clue-id="c1"');
    expect(html).toContain("Buzzers open");
  });

  it("shows a clue settled when the screen loads mid-clue", () => {
    expect(show(onClue("clue"))).not.toContain("animate-clue");
    expect(animated([null, onClue("clue"), onClue("buzzers_open")])).toEqual([null, null, null]);
  });

  it("shows a clue settled when the screen missed the pick", () => {
    const board = trackReveal(NO_REVEAL, view({ version: 1 }));
    const later = onClue("buzz_won", { version: 4 });
    expect(trackReveal(board, later).animatedClueId).toBeNull();
  });

  it("shows a clue settled when it arrives from catching up after a reconnect", () => {
    const board = trackReveal(NO_REVEAL, view({ version: 1 }));
    const next = onClue("clue", { version: 2 });
    expect(trackReveal(board, next).animatedClueId).toBe("c1");
    expect(trackReveal(board, next, true).animatedClueId).toBeNull();
  });

  it("animates a clue picked while watching, and keeps that through later updates", () => {
    expect(
      animated([view(), onClue("clue"), onClue("buzzers_open"), onClue("buzz_won"), view()]),
    ).toEqual([null, "c1", "c1", "c1", null]);
  });

  it("animates a Double Eureka! clue once the wager is in", () => {
    expect(animated([view({ phase: "double_eureka_wager" }), onClue("double_eureka_clue")])).toEqual([
      null,
      "c1",
    ]);
  });

  it("clears the clue on a rapid skip", () => {
    expect(animated([view(), onClue("clue"), view()])).toEqual([null, "c1", null]);
  });
});

describe("Double Eureka! on the TV", () => {
  it("shows the splash, and no clue, until the wager is locked", () => {
    const html = show(view({ phase: "double_eureka_wager" }));
    expect(html).toContain("Double Eureka!");
    expect(html).toContain("Waiting for the wager");
    expect(html).not.toContain(clue.text);
  });

  it("replaces the splash with the clue once the wager is locked", () => {
    const html = show(onClue("double_eureka_clue"));
    expect(html).toContain(clue.text);
    expect(html).not.toContain("Waiting for the wager");
    expect(html).not.toContain("Buzzers");
  });

  it("zooms the clue out of its cell after the splash", () => {
    expect(
      animated([view(), view({ phase: "double_eureka_wager" }), onClue("double_eureka_clue")]),
    ).toEqual([null, null, "c1"]);
  });
});

import { createElement } from "react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardEditState } from "@/app/games/[gameId]/edit/actions";
import { canMoveDoubleEureka, doubleEurekaMoveNote } from "@/lib/board/double-eureka";
import type { Board, BoardClue } from "@/lib/board/load";

/** What the toggle's last save returned. */
let lastResult: BoardEditState = { status: "idle" };
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: () => [lastResult, () => {}, false],
}));
vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSignedInHost: async () => ({ id: "host", email: null }) }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/app/games/[gameId]/launch-button", () => ({ LaunchButton: () => null }));
const loadBoard = vi.fn();
vi.mock("@/lib/board/load", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/board/load")>()),
  loadBoard,
}));

const { DoubleEurekaToggle } = await import("@/app/games/[gameId]/edit/double-eureka-toggle");
const { default: GamePage } = await import("@/app/games/[gameId]/page");

const toggle = (isOn: boolean, roundFull = false) =>
  renderToStaticMarkup(
    createElement(DoubleEurekaToggle, { clueId: "clue-1", isOn, roundFull, cell: "Round 1, Films, 200" }),
  );

beforeEach(() => {
  lastResult = { status: "idle" };
});

describe("DoubleEurekaToggle", () => {
  it("offers to mark an unmarked cell, sending on=true", () => {
    const html = toggle(false);
    expect(html).toContain('name="clueId" value="clue-1"');
    expect(html).toContain('name="on" value="true"');
    expect(html).toContain('aria-label="Mark Double Eureka! (Round 1, Films, 200)"');
    expect(html).not.toContain('role="alert"');
  });

  it("offers to unmark a marked cell, sending on=false", () => {
    const html = toggle(true);
    expect(html).toContain('name="on" value="false"');
    expect(html).toContain('aria-label="Unmark Double Eureka! (Round 1, Films, 200)"');
  });

  it("shows the limit message only while the round is still full", () => {
    lastResult = { status: "error", reason: "limit", message: "Unmark one first." };
    expect(toggle(false, true)).toContain("Unmark one first.");
    expect(toggle(false, false)).not.toContain("Unmark one first.");
  });

  it("says where the mark is when turning on would move it, with the switch still usable", () => {
    const note = "Round 1's Double Eureka! is on Films $400. Turn this on to move it here.";
    expect(doubleEurekaMoveNote(1, "Films", "$400")).toBe(note);
    const html = renderToStaticMarkup(
      createElement(DoubleEurekaToggle, {
        clueId: "clue-1",
        isOn: false,
        roundFull: true,
        cell: "Round 1, Films, 200",
        moveNote: note,
      }),
    ).replaceAll("&#x27;", "'");
    expect(html).toContain(note);
    expect(html).toContain("aria-describedby=");
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain('role="alert"');
    expect(toggle(false, true)).not.toContain("to move it here");
  });

  it("shows other errors, and asks a signed-out host to sign in", () => {
    lastResult = { status: "error", reason: "failed", message: "Please try again." };
    expect(toggle(false)).toContain("Please try again.");
    lastResult = { status: "signed_out" };
    expect(toggle(false)).toContain("Sign in again");
  });
});

describe("canMoveDoubleEureka", () => {
  it("moves only where the round has one", () => {
    expect([canMoveDoubleEureka(1), canMoveDoubleEureka(2)]).toEqual([true, false]);
  });
});

describe("the editor", () => {
  const clue = (id: string, is_double_eureka: boolean): BoardClue => ({
    id,
    row: 0,
    value: 200,
    clue_text: "Clue",
    answer: "Answer",
    is_double_eureka,
  });
  const round = (number: 1 | 2, clues: BoardClue[]): Board["rounds"][number] => ({
    round: number,
    categories: clues.map((c, i) => ({ id: `${c.id}-cat`, position: i as 0 | 1, title: "Films", clues: [c] })),
  });

  async function page(rounds: Board["rounds"]): Promise<string> {
    loadBoard.mockResolvedValue({
      game: {
        id: "g1",
        name: "Party",
        scheduled_date: "2099-01-02",
        round_count: rounds.length,
        final_round_enabled: false,
      },
      rounds,
      finalRound: null,
    });
    const stream = await renderToReadableStream(
      createElement(GamePage, { params: Promise.resolve({ gameId: "g1" }) }),
    );
    await stream.allReady;
    // React separates adjacent text with comments.
    return (await new Response(stream).text()).replaceAll("<!-- -->", "");
  }

  it("shows how many cells are chosen in each round, and marks them", async () => {
    const html = await page([round(1, [clue("a", true), clue("b", false)]), round(2, [clue("c", true)])]);
    expect(html).toContain("Double Eureka!: 1 of 1 chosen");
    expect(html).toContain("Double Eureka!: 1 of 2 chosen");
    // The tiles carry a badge; the Mark/Unmark switch lives in the open clue panel.
    expect(html.match(/data-double-eureka/g)).toHaveLength(2);
  });

  it("shows no Round 2 count for a one-round game", async () => {
    const html = await page([round(1, [clue("a", false)])]);
    expect(html).toContain("Double Eureka!: 0 of 1 chosen");
    expect(html).not.toContain("of 2 chosen");
  });
});

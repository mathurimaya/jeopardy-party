import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Board } from "@/lib/board/load";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
  updateGameSettingsAction: vi.fn(),
  rebuildBoardAction: vi.fn(),
  uploadClueImageAction: vi.fn(),
  removeClueImageAction: vi.fn(),
}));

/** The Edit switch, on unless a test turns it off. */
let editing = true;
vi.mock("@/app/games/[gameId]/edit/edit-mode", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/games/[gameId]/edit/edit-mode")>()),
  useEditMode: () => [editing, () => {}] as const,
}));

const { BoardEditor, CategoryHeading, ClueCell } = await import("@/app/games/[gameId]/edit/board-editor");
const { CluePanel, SaveStatusLine } = await import("@/app/games/[gameId]/edit/clue-panel");
const { createAutosaveStore } = await import("@/lib/board/autosave");
const { CluePhoto, photoError } = await import("@/app/games/[gameId]/edit/clue-photo");

beforeEach(() => {
  editing = true;
});

const HOSTILE = '<img src=x onerror="alert(1)">';

const board = (finalRound: Board["finalRound"], enabled: boolean): Board => ({
  game: { id: "g1", name: "Party", scheduled_date: "2026-12-16", round_count: 1, final_round_enabled: enabled },
  rounds: [
    {
      round: 1,
      categories: [
        {
          id: "cat",
          position: 0,
          title: HOSTILE,
          clues: [{ id: "a", row: 0, value: 200, clue_text: "A clue", answer: "An answer", is_double_eureka: false }],
        },
        null,
      ],
    },
  ],
  finalRound,
});

const render = (value: Board) =>
  renderToStaticMarkup(createElement(BoardEditor, { board: value })).replaceAll("<!-- -->", "");

describe("BoardEditor", () => {
  const final = { category: "Space", clue_text: "Final clue", answer: "Final answer" };

  it("offers each category and clue for editing, with no Save button", () => {
    const html = render(board(final, true));
    expect(html).toContain("Rename category (Round 1, column 1): ");
    expect(html).toContain("Edit clue: ");
    expect(html).toContain("A clue");
    expect(html).toContain("An answer");
    expect(html).toContain("Changes save automatically.");
    expect(html).not.toMatch(/>Save</);
    expect(html).not.toContain("<dialog");
  });

  it("gives the Final Round fields with limits and counters", () => {
    const html = render(board(final, true));
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("5/100 characters");
    expect(html).toContain("10/500 characters");
    expect(html).toContain("12/200 characters");
  });

  it("leaves out the Final Round when it is off, and says when it has no clue", () => {
    expect(render(board(null, false))).not.toContain("Final Round");
    expect(render(board(null, true))).toContain("No Final Round clue yet.");
  });

  it("escapes host text", () => {
    const html = render(board(null, false));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("the Final Round suggestion button", () => {
  const final = { category: "Space", clue_text: "Final clue", answer: "Final answer" };
  const label = "Suggest a new final question";

  it("shows while Edit is on, with the difficulty choice", () => {
    const html = render(board(final, true));
    expect(html).toContain(label);
    expect(html).toContain('value="similar" selected="">Similar</option>');
  });

  it("is hidden while Edit is off, without a clue, or with the round turned off", () => {
    expect(render(board(null, true))).not.toContain(label);
    expect(render(board(final, false))).not.toContain(label);
    editing = false;
    expect(render(board(final, true))).not.toContain(label);
  });
});

describe("CluePanel", () => {
  it("has clue and answer fields with limits and counters", () => {
    const html = renderToStaticMarkup(
      createElement(
        CluePanel,
        {
        cell: "Round 1, Films, 200",
        clueText: "A clue",
        answer: "An answer",
        view: { status: "saved", error: null },
        onChange: () => {},
        onFlush: () => {},
        onClose: () => {},
      }),
    ).replaceAll("<!-- -->", "");
    expect(html).toContain("Round 1, Films, 200");
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("6/500 characters");
    expect(html).toContain("9/200 characters");
    expect(html).toContain("Saved");
  });
});

describe("SaveStatusLine", () => {
  const line = (status: "saving" | "error", error: string | null) =>
    renderToStaticMarkup(createElement(SaveStatusLine, { view: { status, error }, onRetry: () => {} }));

  it("shows progress, or the error with a way to try again", () => {
    expect(line("saving", null)).toContain("Saving…");
    const failed = line("error", "No connection.");
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("No connection.");
    expect(failed).toContain("Try again");
  });
});

describe("the side panel", () => {
  it("starts closed: the board is there and no panel covers it", () => {
    const html = render(board(null, false));
    expect(html).not.toContain("<aside");
    expect(html).toContain("data-clue-id");
    expect(html).toContain('aria-expanded="false"');
  });

  it("keeps the grid in a region that scrolls sideways on a narrow screen", () => {
    const html = render(board(null, false));
    expect(html).toMatch(/role="region"[^>]*class="overflow-x-auto"/);
    expect(html).toContain("min-w-[56rem]");
  });

  it("marks the category heading and every clue tile as a panel trigger", () => {
    const html = render(board(null, false));
    expect(html.match(/data-panel-trigger/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("has no inline rename field and no replacement-category button in the grid", () => {
    const html = render(board(null, false));
    expect(html).not.toContain("Suggest new");
    expect(html).not.toContain("Suggest replacement category");
    expect(html).toContain("Rename category (");
  });

  it("shows the category chip, value and round on top of the open clue", () => {
    const html = renderToStaticMarkup(
      createElement(CluePanel, {
        cell: "Round 1, Films, $200",
        category: "Films",
        valueLabel: "$200",
        roundLabel: "Round 1",
        clueText: "A clue",
        answer: "An answer",
        view: { status: "saved" } as never,
        onChange: () => {},
        onFlush: () => {},
        onClose: () => {},
        doubleEureka: createElement("p", null, "switch slot"),
        } as ComponentProps<typeof CluePanel>,
        createElement("p", null, "ai slot"),
      ),
    );
    for (const text of ["Films", "$200", "Round 1", "switch slot", "ai slot", "Saved", ">Done<"]) {
      expect(html).toContain(text);
    }
    // The switch sits between the fields and the save status.
    expect(html.indexOf("switch slot")).toBeLessThan(html.indexOf("Saved"));
    expect(html.indexOf("Answer")).toBeLessThan(html.indexOf("switch slot"));
  });
});

describe("BoardEditor undo and redo", () => {
  it("shows Undo and Redo in the sticky top bar, off on a fresh board", () => {
    const out = render(board(null, false));
    const bar = out.slice(out.indexOf('class="sticky top-0'), out.indexOf("</h1>") + 2000);
    expect(bar).toContain(">Undo</button>");
    expect(bar).toContain(">Redo</button>");
    expect(out.match(/aria-label="(Undo|Redo)"[^>]*disabled=""/g)).toHaveLength(2);
  });
});

describe("game page header action row", () => {
  const renderWithHeader = () =>
    renderToStaticMarkup(
      createElement(BoardEditor, {
        board: board(null, false),
        header: {
          title: "Party night",
          subtitle: "Wednesday · 1 round",
          settings: true,
          launch: createElement("button", null, "LaunchMarker"),
        },
      }),
    ).replaceAll("<!-- -->", "");

  it("shows the game name and subtitle, then Saved, Undo, Redo, Settings, Launch in that order", () => {
    const html = renderWithHeader();
    expect(html).toContain("Party night");
    expect(html).toContain("Wednesday · 1 round");
    const order = ["Saved", "Undo", "Redo", ">Settings<", "LaunchMarker"].map((text) => html.indexOf(text, html.indexOf("Party night")));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toContain("Edit board");
  });

  it("keeps the plain Edit board title when no header is given", () => {
    expect(render(board(null, false))).toContain("Edit board");
  });
});

describe("clue pictures", () => {
  const photo = (props: Partial<ComponentProps<typeof CluePhoto>> = {}) =>
    renderToStaticMarkup(
      createElement(CluePhoto, { clueId: "a", cell: "Round 1, Films, 200", hasImage: false, ...props }),
    ).replaceAll("<!-- -->", "");

  it("offers Add photo, limited to the three picture types, when the clue has none", () => {
    const html = photo();
    expect(html).toContain("Add photo");
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).toContain('name="image"');
    expect(html).toContain('name="clueId"');
    expect(html).not.toContain("Remove");
    expect(html).not.toContain("<img");
  });

  it("shows the preview with Replace and Remove when it has one", () => {
    const html = photo({ hasImage: true, imageUrl: "https://example.test/signed?token=x" });
    expect(html).toContain('<img src="https://example.test/signed?token=x"');
    expect(html).toContain('alt="Picture for Round 1, Films, 200"');
    expect(html).toContain("Replace");
    expect(html).toContain("Remove");
    expect(html).not.toContain("Add photo");
  });

  it("still shows the controls, with a note, when the preview link is missing", () => {
    const html = photo({ hasImage: true, imageUrl: null });
    expect(html).not.toContain("<img");
    expect(html).toContain("preview isn&#x27;t available");
    expect(html).toContain("Remove");
  });

  it("turns a refusal or sign-out into a message", () => {
    expect(photoError({ status: "idle" })).toBeNull();
    expect(photoError({ status: "saved" })).toBeNull();
    expect(photoError({ status: "signed_out" })).toContain("signed out");
    expect(
      photoError({ status: "error", reason: "invalid", field: "image", message: "That picture is too big. Use one under 2 MB." }),
    ).toBe("That picture is too big. Use one under 2 MB.");
  });

  it("puts the photo slot in the clue panel after the answer", () => {
    const html = renderToStaticMarkup(
      createElement(CluePanel, {
        cell: "c",
        clueText: "A clue",
        answer: "An answer",
        view: { status: "idle", error: null },
        onChange: () => {},
        onFlush: () => {},
        onClose: () => {},
        photo: createElement("div", { id: "slot" }),
        doubleEureka: createElement("div", { id: "eureka" }),
      }),
    );
    expect(html.indexOf("An answer")).toBeLessThan(html.indexOf('id="slot"'));
    expect(html.indexOf('id="slot"')).toBeLessThan(html.indexOf('id="eureka"'));
  });

  it("marks a grid cell that has a picture without hiding its value", () => {
    const withImage = board(null, false);
    const cat = withImage.rounds[0].categories[0]!;
    cat.clues[0] = { ...cat.clues[0]!, has_image: true, image_url: "https://example.test/x" };
    const html = render(withImage);
    expect(html).toContain("data-clue-image");
    expect(html).toContain("Has a picture");
    expect(html).toContain("$200");
    expect(html).not.toContain("https://example.test/x");
    expect(render(board(null, false))).not.toContain("data-clue-image");
  });
});

describe("BoardEditor Edit switch", () => {
  const final = { category: "Space", clue_text: "Final clue", answer: "Final answer" };
  const toggle = (html: string) => html.match(/<button[^>]*role="switch"[^>]*>Edit/)?.[0] ?? "";

  it("off: cells are not buttons and carry no edit cues, but still show the board", () => {
    editing = false;
    const html = render(board(final, true));
    for (const gone of ["data-clue-id", "data-edit-cue", "Edit clue", "Rename category", "aria-expanded"]) {
      expect(html).not.toContain(gone);
    }
    expect(html).toContain("A clue");
    expect(html).toContain("An answer");
    expect(html).toContain("&lt;img");
  });

  it("on: cells show a pencil cue", () => {
    expect(render(board(null, false)).match(/data-edit-cue/g)).toHaveLength(2);
  });

  it("makes the Final Round fields read-only only while off", () => {
    expect(render(board(final, true))).not.toMatch(/readonly/i);
    editing = false;
    expect(render(board(final, true)).match(/readonly=""/gi)).toHaveLength(3);
  });

  it("is a switch named Edit with its pressed state", () => {
    expect(toggle(render(board(null, false)))).toContain('aria-checked="true"');
    editing = false;
    expect(toggle(render(board(null, false)))).toContain('aria-checked="false"');
  });

  it("sits before Settings, and off leaves Undo, Redo and Settings in place", () => {
    editing = false;
    const html = renderToStaticMarkup(
      createElement(BoardEditor, { board: board(null, false), header: { title: "Party", settings: true } }),
    );
    expect(html.indexOf('role="switch"')).toBeGreaterThan(html.indexOf(">Redo<"));
    expect(html.indexOf('role="switch"')).toBeLessThan(html.indexOf(">Settings<"));
    expect(html).toContain(">Undo<");
  });
});

describe("clicking a cell", () => {
  type Node = { props?: { onClick?: (event: unknown) => void; children?: unknown } };
  /** Every click handler in an element tree (no DOM in this environment). */
  const handlers = (node: unknown): ((event: unknown) => void)[] => {
    if (Array.isArray(node)) return node.flatMap(handlers);
    const props = (node as Node | null)?.props;
    if (!props) return [];
    return [...(props.onClick ? [props.onClick] : []), ...handlers(props.children)];
  };
  const category = board(null, false).rounds[0]!.categories[0]!;
  const cells = (on: boolean, onSelect: () => void) => {
    const store = createAutosaveStore();
    return [
      ClueCell({ store, onSelect, editing: on, clue: category.clues[0]!, selected: false }),
      CategoryHeading({ store, onSelect, editing: on, category, place: "here" }),
    ];
  };

  it("opens the panel for a clue or category when Edit is on", () => {
    const onSelect = vi.fn();
    for (const click of handlers(cells(true, onSelect))) click({ currentTarget: "button" });
    expect(onSelect.mock.calls).toEqual([
      [{ kind: "clue", id: "a" }, "button"],
      [{ kind: "category", id: "cat" }, "button"],
    ]);
  });

  it("does nothing when Edit is off: there is nothing to click", () => {
    expect(handlers(cells(false, vi.fn()))).toEqual([]);
  });
});


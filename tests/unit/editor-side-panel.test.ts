import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { classifyPress, EditorSidePanel, PANEL_OWNED_ATTR, PANEL_TRIGGER_ATTR } from "@/components/host/editor-side-panel";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));

/** A stand-in for a DOM element: which selectors it (or an ancestor) matches. */
const el = (matches: string[] = [], connected = true) => ({
  isConnected: connected,
  closest: (selector: string) => (selector.split(",").some((part) => matches.includes(part)) ? {} : null),
});
const TRIGGER = `[${PANEL_TRIGGER_ATTR}]`;
const OWNED = `[${PANEL_OWNED_ATTR}]`;
const inside = (target: object) => ({ contains: (node: never) => node === (target as never) });
const nothing = { contains: () => false };

describe("classifyPress (what a press means to the open panel)", () => {
  it("keeps the panel open for a press inside it", () => {
    const target = el();
    expect(classifyPress(target, inside(target))).toEqual({ close: false });
  });

  it("keeps it open for a press on a trigger, so another clue swaps the panel", () => {
    expect(classifyPress(el([TRIGGER]), nothing)).toEqual({ close: false });
  });

  it("keeps it open for a press inside a layer the panel owns, such as AI suggestions", () => {
    expect(classifyPress(el([OWNED]), nothing)).toEqual({ close: false });
  });

  it("ignores a press on something React already removed", () => {
    expect(classifyPress(el([], false), nothing)).toEqual({ close: false });
  });

  it("closes for a press on empty space and returns focus to the clue", () => {
    expect(classifyPress(el(), nothing)).toEqual({ close: true, restoreFocus: true });
  });

  it("closes for a press on another control but leaves the focus where the press put it", () => {
    expect(classifyPress(el(["button"]), nothing)).toEqual({ close: true, restoreFocus: false });
    expect(classifyPress(el(["input"]), null)).toEqual({ close: true, restoreFocus: false });
  });
});

describe("EditorSidePanel", () => {
  const html = renderToStaticMarkup(
    createElement(
      EditorSidePanel,
      { label: "Round 1, Films, $200", onClose: () => {} } as Omit<ComponentProps<typeof EditorSidePanel>, "children"> as never,
      createElement("p", null, "Inside"),
    ),
  );

  const classes = new Set(/class="([^"]*)"/.exec(html)![1].split(" "));

  it("is a named, focusable blue card holding its content", () => {
    expect(html).toContain('aria-label="Round 1, Films, $200"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("bg-blue-card");
    expect(html).toContain("w-[380px]");
    expect(html).toContain("Inside");
  });

  it("covers the board full width under 900px", () => {
    // Whole class names: a missing space would fuse two of them and still match a substring.
    for (const name of ["max-[900px]:fixed", "max-[900px]:inset-0", "max-[900px]:w-auto", "min-[901px]:sticky", "min-[901px]:top-4"]) {
      expect(classes.has(name)).toBe(true);
    }
  });
});

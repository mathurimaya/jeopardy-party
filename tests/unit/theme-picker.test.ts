import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoardChoices } from "@/app/games/new/board-choices";
import { THEMES } from "@/lib/starter-bank/packs";

const render = (props: Parameters<typeof BoardChoices>[0] = {}) =>
  renderToStaticMarkup(createElement(BoardChoices, props));

const checkedPack = (markup: string) => markup.match(/name="pack" checked="" value="([^"]+)"/)?.[1];

describe("the New game theme picker", () => {
  it("renders a card with label and description for every registry theme", () => {
    const markup = render();
    expect(markup).toContain("<legend");
    expect(markup).toContain(">Theme</legend>");
    for (const theme of THEMES) {
      expect(markup).toContain(`value="${theme.id}"`);
      expect(markup).toContain(theme.label);
      expect(markup).toContain(theme.description);
    }
    expect(markup.match(/name="pack"/g)).toHaveLength(THEMES.length);
  });

  it("uses real radio inputs so the cards work from the keyboard", () => {
    const markup = render();
    expect(markup.match(/<input type="radio"[^>]*name="pack"/g)).toHaveLength(THEMES.length);
  });

  it("selects the default theme first", () => {
    expect(checkedPack(render())).toBe("regular");
  });

  it("keeps the chosen theme and shows the error when the form comes back with one", () => {
    const markup = render({ values: { pack: "christmas" }, errors: { pack: "Choose a theme." } });
    expect(checkedPack(markup)).toBe("christmas");
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Choose a theme.");
    expect(markup).toContain('aria-describedby="pack-error"');
  });
});

describe("the theme limit", () => {
  it("matches the generator's own limit", async () => {
    const { GAME_THEME_MAX_LENGTH } = await import("@/lib/games/limits");
    const { CATEGORY_HINT_MAX_LENGTH } = await import("@/lib/board/edits");
    expect(GAME_THEME_MAX_LENGTH).toBe(CATEGORY_HINT_MAX_LENGTH);
  });
});

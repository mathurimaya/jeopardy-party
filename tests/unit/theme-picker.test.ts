import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoardChoices } from "@/app/games/new/board-choices";
import { isCluePack, THEMES } from "@/lib/starter-bank/packs";

const render = (props: Parameters<typeof BoardChoices>[0] = {}) =>
  renderToStaticMarkup(createElement(BoardChoices, props));

const selectedPack = (markup: string) => markup.match(/<option value="([^"]+)" selected="">/)?.[1];

describe("the theme dropdown", () => {
  it("lists Regular, Christmas and Mixed in one dropdown named pack, not Baby shower", () => {
    const markup = render();
    expect(markup.match(/<select[^>]*name="pack"/g)).toHaveLength(1);
    expect(markup).toMatch(/<label for="pack"[^>]*>Theme<\/label>/);
    const options = [...render({ allowCustomTheme: true }).matchAll(/<option [^>]*>([^<]*)<\/option>/g)].map((m) => m[1]);
    expect(options).toEqual(["Regular", "Christmas", "Mixed (regular and Christmas)", "Type your own…"]);
    expect(markup).not.toContain("baby-shower");
    expect(markup).not.toContain('type="radio" name="pack"');
  });

  it("selects the default theme first and shows its description under the dropdown", () => {
    const markup = render();
    expect(selectedPack(markup)).toBe("regular");
    const regular = THEMES.find((theme) => theme.id === "regular")!;
    expect(markup).toMatch(new RegExp(`<p id="pack-hint"[^>]*>${regular.description}</p>`));
    expect(markup).toMatch(/aria-describedby="pack-hint"/);
  });

  it("shows the chosen theme's description, not the others'", () => {
    const markup = render({ values: { pack: "christmas" } });
    const christmas = THEMES.find((theme) => theme.id === "christmas")!;
    expect(markup).toContain(christmas.description);
    for (const theme of THEMES.filter((t) => t.id !== "christmas")) expect(markup).not.toContain(theme.description);
  });

  it("keeps the chosen theme and shows the error when the form comes back with one", () => {
    const markup = render({ values: { pack: "christmas" }, errors: { pack: "Choose a theme." } });
    expect(selectedPack(markup)).toBe("christmas");
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Choose a theme.");
    expect(markup).toContain('aria-describedby="pack-error pack-hint"');
    expect(markup).toContain('aria-invalid="true"');
  });

  it("offers Type your own last only where allowed, and it reveals the theme field", () => {
    expect(render()).not.toContain('value="custom"');
    const offered = render({ allowCustomTheme: true });
    expect(offered).toMatch(/<option value="custom">Type your own…<\/option><\/select>/);
    expect(offered).not.toContain('name="theme"');
    const picked = render({ allowCustomTheme: true, values: { pack: "custom", theme: "Pirates" } });
    expect(selectedPack(picked)).toBe("custom");
    expect(picked).toContain('name="theme"');
    expect(picked).toContain('value="Pirates"');
  });
});

describe("an old Baby shower game", () => {
  it("keeps its theme listed and selected, and the server still accepts it", () => {
    const markup = render({ values: { pack: "baby-shower" } });
    expect(selectedPack(markup)).toBe("baby-shower");
    expect(markup).toContain(">Baby shower</option>");
    for (const theme of THEMES) expect(isCluePack(theme.id)).toBe(true);
  });
});

describe("the theme limit", () => {
  it("matches the generator's own limit", async () => {
    const { GAME_THEME_MAX_LENGTH } = await import("@/lib/games/limits");
    const { CATEGORY_HINT_MAX_LENGTH } = await import("@/lib/board/edits");
    expect(GAME_THEME_MAX_LENGTH).toBe(CATEGORY_HINT_MAX_LENGTH);
  });
});

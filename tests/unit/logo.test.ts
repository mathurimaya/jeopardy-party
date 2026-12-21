import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Logo, type LogoSize } from "@/components/logo";
import { APP_NAME } from "@/lib/brand";

const sizes: LogoSize[] = ["hero", "tv-lobby", "tv-board", "phone-bar", "phone-join", "host"];

describe("Logo", () => {
  it("renders the app name as its text, so the accessible name is APP_NAME", () => {
    expect(renderToStaticMarkup(createElement(Logo))).toContain(`>${APP_NAME}</span>`);
  });

  it.each(sizes)("renders the %s variant in flat Bright Amber Luckiest Guy", (size) => {
    const html = renderToStaticMarkup(createElement(Logo, { size }));
    expect(html).toContain(`data-logo="${size}"`);
    expect(html).toContain("font-logo");
    expect(html).toContain("text-bright-amber");
    expect(html).not.toMatch(/shadow|stroke|outline/);
  });

  it("accepts an extra class", () => {
    expect(renderToStaticMarkup(createElement(Logo, { className: "mx-auto" }))).toContain("mx-auto");
  });
});

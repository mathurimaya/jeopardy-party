import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveEditNotice } from "@/components/host/live-edit-notice";

describe("LiveEditNotice", () => {
  it("says the game is live and links to its control panel", () => {
    const html = renderToStaticMarkup(createElement(LiveEditNotice, { gameId: "abc" }));
    expect(html).toContain("This game is live. End the game to edit it.");
    expect(html).toContain('href="/games/abc/control"');
  });
});

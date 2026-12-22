import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JoinBody, JoinScreen } from "@/app/join/join-screen";

describe("join screens", () => {
  it("keep the large logo on the join states", () => {
    expect(renderToStaticMarkup(createElement(JoinScreen, null, "FORM"))).toContain('data-logo="phone-join"');
    expect(renderToStaticMarkup(createElement(JoinBody, null, "FORM"))).toContain('data-logo="phone-join"');
  });

  it("only JoinScreen supplies the phone frame", () => {
    expect(renderToStaticMarkup(createElement(JoinScreen, null, "FORM"))).toContain("data-phone-frame");
    expect(renderToStaticMarkup(createElement(JoinBody, null, "FORM"))).not.toContain("data-phone-frame");
  });
});

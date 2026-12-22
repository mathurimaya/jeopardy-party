import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JoinBody, JoinScreen } from "@/app/join/join-screen";
import { KEEP_TAB_OPEN_TIP, RETENTION_NOTE } from "@/app/join/messages";
import { KeepOpenTip } from "@/components/player/keep-open-tip";
import { RetentionNote } from "@/components/player/retention-note";

describe("join screens", () => {
  it("keep the large logo on the join states", () => {
    expect(renderToStaticMarkup(createElement(JoinScreen, null, "FORM"))).toContain('data-logo="phone-join"');
    expect(renderToStaticMarkup(createElement(JoinBody, null, "FORM"))).toContain('data-logo="phone-join"');
  });

  it("only JoinScreen supplies the phone frame", () => {
    expect(renderToStaticMarkup(createElement(JoinScreen, null, "FORM"))).toContain("data-phone-frame");
    expect(renderToStaticMarkup(createElement(JoinBody, null, "FORM"))).not.toContain("data-phone-frame");
  });

  it("the keep-open tip shows the shared copy", () => {
    const html = renderToStaticMarkup(createElement(KeepOpenTip));
    expect(html).toContain(KEEP_TAB_OPEN_TIP);
    expect(html).toContain("data-keep-open-tip");
  });

  it("the retention note says names are deleted after 30 days", () => {
    const html = renderToStaticMarkup(createElement(RetentionNote));
    expect(html).toContain(RETENTION_NOTE);
    expect(RETENTION_NOTE).toContain("30 days");
    expect(html).toContain("data-retention-note");
  });
});

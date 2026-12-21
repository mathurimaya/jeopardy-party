import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  Pill,
  buttonClass,
  pillClass,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "tertiary", "danger"];
const SIZES: ButtonSize[] = ["sm", "md", "phone", "tv"];

describe("buttonClass", () => {
  it.each(VARIANTS)("%s has a focus-visible ring and a disabled style", (variant) => {
    const cls = buttonClass(variant, "md");
    expect(cls).toContain("rounded-full");
    expect(cls).toContain("focus-visible:outline-bright-amber");
    expect(cls).toContain("disabled:opacity-40");
  });

  it("maps each variant to its design-system look", () => {
    expect(buttonClass("primary")).toContain("bg-berry-lipstick");
    expect(buttonClass("primary")).toContain("font-display");
    expect(buttonClass("secondary")).toContain("--french-blue");
    expect(buttonClass("secondary")).toContain("font-sans");
    expect(buttonClass("tertiary")).toContain("text-text-soft");
    expect(buttonClass("danger")).toContain("3px_var(--berry-lipstick)");
  });

  it.each(SIZES)("size %s adds its own sizing", (size) => {
    expect(buttonClass("primary", size)).not.toBe(buttonClass("primary", size === "sm" ? "tv" : "sm"));
  });

  it("uses the type-scale tokens for phone and tv", () => {
    expect(buttonClass("primary", "phone")).toContain("text-phone-button");
    expect(buttonClass("primary", "tv")).toContain("text-tv-label");
  });

  it("is stable and merges a caller className instead of replacing", () => {
    expect(buttonClass("primary", "md")).toBe(buttonClass("primary", "md"));
    const cls = buttonClass("primary", "md", "w-full");
    expect(cls).toContain("bg-berry-lipstick");
    expect(cls.endsWith("w-full")).toBe(true);
  });
});

describe("Button", () => {
  it("defaults to type=button, never submit", () => {
    expect(renderToStaticMarkup(createElement(Button, null, "Go"))).toContain('type="button"');
  });

  it("lets a caller opt in to submit", () => {
    expect(renderToStaticMarkup(createElement(Button, { type: "submit" }, "Go"))).toContain(
      'type="submit"',
    );
  });

  it("renders the disabled attribute", () => {
    const html = renderToStaticMarkup(createElement(Button, { disabled: true }, "Go"));
    expect(html).toContain('disabled=""');
  });

  it("is not disabled by default", () => {
    expect(renderToStaticMarkup(createElement(Button, null, "Go"))).not.toContain('disabled=""');
  });

  it("forwards aria-* attributes and merges className", () => {
    const html = renderToStaticMarkup(
      createElement(Button, { "aria-label": "Buzz in", className: "w-full" }, "Go"),
    );
    expect(html).toContain('aria-label="Buzz in"');
    expect(html).toContain("w-full");
    expect(html).toContain("bg-berry-lipstick");
  });

  it("passes onClick through unchanged", () => {
    const onClick = vi.fn();
    const el = Button({ onClick, children: "Go" });
    expect(isValidElement(el)).toBe(true);
    expect((el.props as { onClick: unknown }).onClick).toBe(onClick);
  });
});

describe("Pill", () => {
  it("live is Berry Lipstick with a dot", () => {
    const html = renderToStaticMarkup(createElement(Pill, { tone: "live" }, "LIVE"));
    expect(html).toContain("bg-berry-lipstick");
    expect(html).toContain("bg-current");
    expect(html).toContain("LIVE");
  });

  it("quiet is French Blue with soft text", () => {
    const cls = pillClass("quiet");
    expect(cls).toContain("bg-french-blue");
    expect(cls).toContain("text-text-soft");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TAGLINE } from "@/lib/brand";
import type { SignInState } from "@/lib/auth/magic-link";

/** What the sign-in action last returned. */
let lastResult: SignInState = { status: "idle" };
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: () => [lastResult, () => {}, false],
}));
const signIn = vi.fn();
vi.mock("@/app/(auth)/sign-in/actions", () => ({ signIn }));

const { default: Home } = await import("@/app/page");
const { SignInForm } = await import("@/app/(auth)/sign-in/sign-in-form");

const home = () => renderToStaticMarkup(createElement(Home));
const form = (variant?: "card" | "home") => renderToStaticMarkup(createElement(SignInForm, { variant }));

beforeEach(() => {
  lastResult = { status: "idle" };
});

describe("home page host sign-in", () => {
  it("home page renders sign-in form and no Coming soon", () => {
    const html = home();
    expect(html).toContain('data-logo="hero"');
    expect(html).toContain(APP_TAGLINE);
    expect(html).toContain("Are you a host?");
    expect(html).toContain("Email address");
    expect(html).toContain('name="email"');
    expect(html).toContain("Email me a sign-in link");
    expect(html).toContain("No password needed.");
    expect(html).not.toContain("Coming soon");
    expect(html).not.toContain("Host sign in");
    expect(html).not.toContain("<header");
  });

  it("sign-in form sent state replaces form", () => {
    lastResult = { status: "sent" };
    for (const html of [home(), form("card")]) {
      expect(html).toContain("Check your email");
      expect(html).not.toContain('name="email"');
      expect(html).not.toContain("Are you a host?");
    }
  });

  it("sign-in form invalid email error", () => {
    lastResult = { status: "invalid" };
    for (const html of [home(), form("card")]) {
      expect(html).toContain("Enter a valid email address.");
      expect(html).toContain('aria-invalid="true"');
    }
  });

  it("home and the sign-in page share one form", () => {
    for (const html of [form("home"), form("card")]) {
      expect(html).toContain('id="email"');
      expect(html).toContain("Email me a sign-in link");
      expect(html).toContain('aria-invalid="false"');
    }
  });
});

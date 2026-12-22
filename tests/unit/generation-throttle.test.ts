import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createGenerationThrottle, MAX_GENERATIONS, GENERATION_WINDOW_MS } = await import("@/lib/ai/generation-throttle");

describe("generation throttle", () => {
  it("allows up to the cap", () => {
    const throttle = createGenerationThrottle(() => 1000);
    for (let i = 0; i < MAX_GENERATIONS; i++) expect(throttle.take("h1")).toBe(true);
  });

  it("blocks after the cap, per host", () => {
    const throttle = createGenerationThrottle(() => 1000);
    for (let i = 0; i < MAX_GENERATIONS; i++) throttle.take("h1");
    expect(throttle.take("h1")).toBe(false);
    expect(throttle.take("h2")).toBe(true);
  });

  it("resets when the window ends", () => {
    let time = 1000;
    const throttle = createGenerationThrottle(() => time);
    for (let i = 0; i < MAX_GENERATIONS; i++) throttle.take("h1");
    time += GENERATION_WINDOW_MS - 1;
    expect(throttle.take("h1")).toBe(false);
    time += 1;
    expect(throttle.take("h1")).toBe(true);
  });

  it("does not lock a host out when the clock goes backwards", () => {
    let time = 10_000_000;
    const throttle = createGenerationThrottle(() => time);
    for (let i = 0; i < MAX_GENERATIONS; i++) throttle.take("h1");
    time = 5_000;
    expect(throttle.take("h1")).toBe(true);
  });
});

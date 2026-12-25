import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  createGenerationThrottle,
  generationThrottle,
  suggestionThrottle,
  MAX_GENERATIONS,
  MAX_SUGGESTIONS,
  GENERATION_WINDOW_MS,
} = await import("@/lib/ai/generation-throttle");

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

  it("counts suggestions up to 30, apart from whole boards", () => {
    expect(MAX_SUGGESTIONS).toBe(30);
    for (let i = 0; i < MAX_SUGGESTIONS; i++) expect(suggestionThrottle.take("h9")).toBe(true);
    expect(suggestionThrottle.take("h9")).toBe(false);
    for (let i = 0; i < MAX_GENERATIONS; i++) expect(generationThrottle.take("h9")).toBe(true);
    expect(generationThrottle.take("h9")).toBe(false);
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

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUTO_OPEN_DELAY_MS } from "@/lib/game/control";

/** Reads the TV clue zoom length from globals.css, so the test follows the real animation. */
function clueZoomMs(): number {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const match = css.match(/--animate-clue-zoom:\s*clue-zoom\s+(\d+)ms/);
  if (!match) throw new Error("clue-zoom duration not found in globals.css");
  return Number(match[1]);
}

describe("auto-open buzzer delay", () => {
  it("opens buzzers 0.7 seconds after the clue shows", () => {
    expect(AUTO_OPEN_DELAY_MS).toBe(700);
  });

  it("waits longer than the TV clue zoom, so the clue finishes zooming first", () => {
    expect(clueZoomMs()).toBe(650);
    expect(AUTO_OPEN_DELAY_MS).toBeGreaterThan(clueZoomMs());
  });
});

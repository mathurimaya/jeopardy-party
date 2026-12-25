import { describe, expect, it } from "vitest";
import { cellPress } from "@/app/games/[gameId]/edit/selection";

describe("pressing a board cell", () => {
  it("closes the panel when the open clue is pressed again", () => {
    expect(cellPress({ kind: "clue", id: "c1" }, { kind: "clue", id: "c1" })).toBe("close");
  });

  it("closes the panel when the open category is pressed again", () => {
    expect(cellPress({ kind: "category", id: "k1" }, { kind: "category", id: "k1" })).toBe("close");
  });

  it("switches to a different clue or category", () => {
    expect(cellPress({ kind: "clue", id: "c1" }, { kind: "clue", id: "c2" })).toBe("open");
    expect(cellPress({ kind: "clue", id: "c1" }, { kind: "category", id: "k1" })).toBe("open");
    expect(cellPress({ kind: "category", id: "k1" }, { kind: "category", id: "k2" })).toBe("open");
  });

  it("opens when nothing, or only Settings, is open", () => {
    expect(cellPress(null, { kind: "clue", id: "c1" })).toBe("open");
    expect(cellPress({ kind: "settings", id: "c1" }, { kind: "clue", id: "c1" })).toBe("open");
  });

  it("matches on kind as well as id", () => {
    expect(cellPress({ kind: "category", id: "same" }, { kind: "clue", id: "same" })).toBe("open");
  });
});

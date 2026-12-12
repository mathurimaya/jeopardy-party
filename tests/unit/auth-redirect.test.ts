import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_SIGN_IN, isHostRoute, safeNextPath } from "@/lib/auth/redirect";

describe("safeNextPath", () => {
  it("keeps same-site relative paths, with query and hash", () => {
    expect(safeNextPath("/games")).toBe("/games");
    expect(safeNextPath("/games/123?tab=board#clue")).toBe("/games/123?tab=board#clue");
  });

  it.each([
    ["missing", null],
    ["undefined", undefined],
    ["empty", ""],
    ["absolute https URL", "https://evil.example/steal"],
    ["absolute http URL", "http://evil.example"],
    ["javascript: URL", "javascript:alert(1)"],
    ["protocol-relative", "//evil.example/steal"],
    ["backslash trick", "/\\evil.example"],
    ["backslash protocol-relative", "\\\\evil.example"],
    ["tab hiding a second slash", "/\t/evil.example"],
    ["newline", "/steal\n"],
    ["relative without slash", "games"],
    ["overlong", `/${"a".repeat(2048)}`],
  ])("rejects %s", (_label, value) => {
    expect(safeNextPath(value)).toBe(DEFAULT_AFTER_SIGN_IN);
  });
});

describe("isHostRoute", () => {
  it("covers /games and everything below it", () => {
    expect(isHostRoute("/games")).toBe(true);
    expect(isHostRoute("/games/")).toBe(true);
    expect(isHostRoute("/games/abc/edit")).toBe(true);
  });

  it("leaves public pages alone", () => {
    expect(isHostRoute("/")).toBe(false);
    expect(isHostRoute("/sign-in")).toBe(false);
    expect(isHostRoute("/gamesroom")).toBe(false);
    expect(isHostRoute("/auth/callback")).toBe(false);
  });
});

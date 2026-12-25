import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ clue: vi.fn(), category: vi.fn(), final: vi.fn() }));
vi.mock("@/app/games/[gameId]/edit/ai-actions", () => ({
  suggestClueAlternativesAction: actions.clue,
  suggestReplacementCategoryAction: actions.category,
  suggestFinalRoundAction: actions.final,
}));

const { POST } = await import("@/app/games/[gameId]/edit/suggest/route");

function post(kind: string, headers: Record<string, string> = { origin: "https://play.test", host: "play.test" }) {
  const body = new FormData();
  body.set("kind", kind);
  return POST(new Request("https://play.test/games/g/edit/suggest", { method: "POST", headers, body }));
}

beforeEach(() => {
  actions.clue.mockReset().mockResolvedValue({ status: "signed_out" });
  actions.category.mockReset().mockResolvedValue({ status: "signed_out" });
  actions.final.mockReset().mockResolvedValue({ status: "signed_out" });
});

describe("the suggest route", () => {
  it("passes each kind to its action", async () => {
    expect(await (await post("clue")).json()).toEqual({ status: "signed_out" });
    await post("category");
    await post("final");
    expect(actions.final).toHaveBeenCalledTimes(1);
    expect(actions.clue).toHaveBeenCalledTimes(1);
    expect(actions.category).toHaveBeenCalledTimes(1);
  });

  it("refuses another site, or no origin, before anything runs", async () => {
    expect((await post("clue", { origin: "https://evil.test", host: "play.test" })).status).toBe(403);
    expect((await post("clue", { origin: "null", host: "play.test" })).status).toBe(403);
    expect((await post("clue", { host: "play.test" })).status).toBe(403);
    expect(actions.clue).not.toHaveBeenCalled();
  });

  it("refuses an unknown kind", async () => {
    expect((await post("other")).status).toBe(400);
  });
});

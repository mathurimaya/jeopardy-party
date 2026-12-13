import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/sessions/[sessionId]/view/route";
import { hostViewAction } from "@/app/games/[gameId]/control/actions";
import { loadHostView } from "@/lib/game/host-view";
import { getSignedInHost } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/session", () => ({ getSignedInHost: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const SESSION = "00000000-0000-4000-8000-000000000001";

const state = {
  phase: "final",
  round: 1,
  roundCount: 1,
  finalRoundEnabled: true,
  categories: [],
  clues: [],
  players: [{ id: "p1", name: "Ada", score: 100, removed: false }],
  activeClueId: null,
  lockedOutPlayerIds: [],
  buzz: null,
  final: { entries: [{ playerId: "p1", correct: null }], revealOrder: [], deadline: null },
};

/** Every row carries answers, as a careless query would get them. */
function respond({ table }: Query) {
  if (table === "live_sessions") {
    return { data: { id: SESSION, game_id: "g", status: "in_progress", state, version: 4 } };
  }
  if (table === "game_final_rounds") {
    return { data: { category: "Rivers", clue_text: "SECRET-CLUE", answer: "SECRET-NILE" } };
  }
  return {
    data: [{ player_id: "p1", wager: 5, answer: "SECRET-TYPED", submitted_at: "now", result: null }],
  };
}

const get = (sessionId: string) =>
  GET(new Request("http://localhost"), { params: Promise.resolve({ sessionId }) });

beforeEach(() => {
  vi.mocked(createAdminClient).mockReturnValue(fakeClient(respond).client);
});

describe("public view route", () => {
  it("serves the Final Round progress without any answer", async () => {
    const response = await get(SESSION);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).not.toContain("SECRET");
    expect(JSON.parse(body).final).toEqual({
      category: "Rivers",
      players: [{ playerId: "p1", name: "Ada", eligible: true, hasWagered: true, hasAnswered: true, result: null }],
    });
  });

  it("still serves the Final Round progress in a later Final Round phase", async () => {
    const later = { ...state, phase: "final_reveal" };
    vi.mocked(createAdminClient).mockReturnValue(
      fakeClient((query) =>
        query.table === "live_sessions"
          ? { data: { id: SESSION, game_id: "g", status: "in_progress", state: later, version: 4 } }
          : respond(query),
      ).client,
    );
    const body = await (await get(SESSION)).text();
    expect(body).not.toContain("SECRET");
    expect(JSON.parse(body).final.category).toBe("Rivers");
  });

  it("never asks the database for an answer", async () => {
    const fake = fakeClient(respond);
    vi.mocked(createAdminClient).mockReturnValue(fake.client);
    await get(SESSION);
    const selected = fake.queries
      .filter((q) => q.table !== "live_sessions")
      .map((q) => q.calls.find(([method]) => method === "select")?.[1]);
    expect(selected).toEqual(["category", "player_id, wager, submitted_at, result"]);
  });

  it("answers 404 for an unknown session", async () => {
    vi.mocked(createAdminClient).mockReturnValue(fakeClient(() => ({ data: null })).client);
    expect((await get(SESSION)).status).toBe(404);
    expect((await get("not-an-id")).status).toBe(404);
  });

  it("answers 500 without details when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createAdminClient).mockReturnValue(
      fakeClient(() => ({ error: { message: "database detail" } })).client,
    );
    const response = await get(SESSION);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "unavailable" });
    vi.restoreAllMocks();
  });
});

describe("host view", () => {
  it("gives the owning host the answers", async () => {
    const view = await loadHostView(fakeClient(respond).client, SESSION);
    expect(view?.finalRound?.answer).toBe("SECRET-NILE");
    expect(view?.finalEntries[0].answer).toBe("SECRET-TYPED");
  });

  it("is null, and reads nothing more, when row-level security hides the session", async () => {
    const hidden = fakeClient(() => ({ data: null }));
    expect(await loadHostView(hidden.client, SESSION)).toBeNull();
    expect(hidden.queries.map((q) => q.table)).toEqual(["live_sessions"]);
  });

  it("is null for someone signed out", async () => {
    vi.mocked(getSignedInHost).mockResolvedValue(null);
    vi.mocked(createClient).mockResolvedValue(fakeClient(respond).client as never);
    expect(await hostViewAction(SESSION)).toBeNull();
    vi.mocked(getSignedInHost).mockResolvedValue({ id: "h", email: null });
    expect((await hostViewAction(SESSION))?.version).toBe(4);
  });
});

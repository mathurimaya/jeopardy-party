import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playerFinalAnswer, playerFinalWager } from "@/app/join/[code]/actions";
import { PlayerShell } from "@/app/join/[code]/player-shell";
import { answerError, wagerError } from "@/app/join/messages";
import {
  createAutoSend,
  FinalRound,
  sendFinalAnswer,
  submitFinalWagerFromPhone,
} from "@/components/player/final-round";
import type { GameState, Phase } from "@/lib/game/engine";
import { hashDeviceToken, submitFinalAnswer, submitFinalWager } from "@/lib/game/player-events";
import { playerCookieName } from "@/lib/game/player-session";
import { projectState, type PublicView } from "@/lib/game/projection";
import type { SessionRepo, StoredSession } from "@/lib/game/store";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name)! } : undefined),
  }),
  headers: async () => new Headers(),
}));
const admin = vi.hoisted(() => ({ client: undefined as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin.client }));
vi.mock("@/lib/game/player-events", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/game/player-events")>()),
  submitFinalWager: vi.fn(),
  submitFinalAnswer: vi.fn(),
}));

const SESSION = "00000000-0000-4000-8000-000000000001";
const ADA = "00000000-0000-4000-8000-00000000000a";
const BROKE = "00000000-0000-4000-8000-00000000000b";
const TOKEN = "t".repeat(43);
const DEADLINE = 1_800_000_000_000;

/** Ada plays on 900; Broke finished on exactly 0 and sits out. */
const state = (phase: Phase, finalRoundEnabled = true) =>
  ({
    phase,
    round: 1,
    roundCount: 1,
    finalRoundEnabled,
    categories: [],
    clues: [],
    activeClueId: null,
    players: [
      { id: ADA, name: "Ada", score: 900, removed: false },
      { id: BROKE, name: "Broke", score: 0, removed: false },
    ],
    lockedOutPlayerIds: [],
    buzz: null,
    doubleEureka: null,
    final: { entries: [{ playerId: ADA, correct: null }], deadline: DEADLINE, revealOrder: [] },
  }) as unknown as GameState;

type Entry = { wager: number; answered: boolean };

const viewOf = (
  phase: Phase,
  { left = 60, entry, enabled = true }: { left?: number; entry?: Entry; enabled?: boolean } = {},
): PublicView =>
  projectState(state(phase, enabled), {
    sessionId: SESSION,
    version: 2,
    finalCategory: "Oceans",
    finalClue: "SECRET-CLUE",
    now: DEADLINE - left * 1000,
    finalEntries: entry
      ? [
          {
            player_id: ADA,
            wager: entry.wager,
            submitted_at: entry.answered ? "2026-01-01" : null,
            result: null,
          },
        ]
      : [],
  });

const html = (view: PublicView, playerId = ADA) =>
  renderToStaticMarkup(createElement(FinalRound, { view, playerId }));

const phone = (view: PublicView, playerId: string) =>
  renderToStaticMarkup(
    createElement(PlayerShell, { sessionId: SESSION, playerId, gameTitle: "Party", initialView: view }),
  );

describe("the finalist's screens", () => {
  it("asks for a wager from $0 to the score, then shows it locked", () => {
    const open = html(viewOf("final_wagers"));
    expect(open).toContain("From $0 to $900");
    expect(open).toContain("Lock in wager");
    const locked = html(viewOf("final_wagers", { entry: { wager: 777, answered: false } }));
    expect(locked).toContain("Your wager is locked.");
    expect(locked).not.toContain("<form");
    expect(locked).not.toContain("777");
  });

  it("shows the answer field only in the clue phase", () => {
    for (const phase of ["final", "final_wagers", "final_wagers_locked", "final_answers_locked", "final_reveal"] as const) {
      expect(html(viewOf(phase))).not.toContain("final-answer");
    }
    const markup = html(viewOf("final_clue"));
    expect(markup).toContain('maxLength="200"');
    expect(markup).not.toContain("SECRET");
  });

  it.each([60, 17])("counts down to the projection's deadline: %d seconds", (left) => {
    expect(html(viewOf("final_clue", { left }))).toContain(`${left} seconds left`);
  });

  it("says whether the answer got in once answers are locked", () => {
    const sent = { wager: 1, answered: true };
    expect(html(viewOf("final_clue", { entry: sent }))).toContain("Your answer is in.");
    expect(html(viewOf("final_answers_locked", { entry: sent }))).toContain("Your answer is in.");
    expect(html(viewOf("final_answers_locked"))).toContain("No answer was received");
  });

  it("never appears when the game has no Final Round", () => {
    const view = viewOf("final_wagers", { enabled: false });
    expect(view.final).toBeNull();
    expect(html(view)).toBe("");
  });

  it("gives the form to a finalist and the sitting-out screen to a player on $0", () => {
    for (const phase of ["final_wagers", "final_clue"] as const) {
      expect(phone(viewOf(phase), ADA)).toContain("<form");
      const out = phone(viewOf(phase), BROKE);
      expect(out).toContain("sitting out");
      expect(out).not.toContain("<form");
      expect(html(viewOf(phase), BROKE)).toBe("");
    }
  });
});

describe("sending by itself when time runs out", () => {
  it("waits for the lead time, then sends once", () => {
    const auto = createAutoSend();
    expect(auto(DEADLINE, 3, "Nile")).toBe(false);
    expect(auto(DEADLINE, 2, "Nile")).toBe(true);
    expect(auto(DEADLINE, 2, "Niles")).toBe(false);
    expect(auto(DEADLINE, 1, "Niles")).toBe(false);
  });

  it("tries once more at 0, for a phone that woke late or failed", () => {
    const auto = createAutoSend();
    expect(auto(DEADLINE, 0, "Nile")).toBe(true);
    expect(auto(DEADLINE, 0, "Nile")).toBe(false);
  });

  it("never sends blank text, nor the first letter typed after the lead time", () => {
    const auto = createAutoSend();
    expect(auto(DEADLINE, 2, "  ")).toBe(false);
    expect(auto(DEADLINE, 1, "N")).toBe(false);
    expect(auto(DEADLINE, 0, "Nile")).toBe(true);
    expect(createAutoSend()(DEADLINE, 0, "")).toBe(false);
  });
});

describe("what a finalist is told", () => {
  it("passes the wager on and explains a refusal", async () => {
    const send = vi.fn().mockResolvedValueOnce({ ok: true });
    expect(await submitFinalWagerFromPhone(SESSION, 900, 900, send)).toBeNull();
    expect(send).toHaveBeenCalledExactlyOnceWith(SESSION, 900);
    send.mockResolvedValueOnce({ ok: false, reason: "invalid_wager" });
    expect(await submitFinalWagerFromPhone(SESSION, 900, 901, send)).toBe(
      "Wager a whole number from $0 to $900.",
    );
    expect(wagerError("not_eligible", undefined, 0, 0)).toMatch(/above \$0/);
  });

  it("gives a friendly message for a late answer, and survives a dropped request", async () => {
    const send = vi.fn().mockResolvedValueOnce({ ok: true });
    expect(await sendFinalAnswer(SESSION, "Nile", send)).toBeNull();
    send.mockResolvedValueOnce({ ok: false, reason: "deadline_passed" });
    expect(await sendFinalAnswer(SESSION, "Nile", send)).toMatch(/Time's up/);
    send.mockRejectedValueOnce(new Error("offline"));
    expect(await sendFinalAnswer(SESSION, "Nile", send)).toMatch(/Try again/);
    expect(answerError("wrong_phase")).toMatch(/Time's up/);
    expect(answerError("invalid_answer")).toMatch(/200/);
  });
});

describe("playerFinalWager and playerFinalAnswer", () => {
  let session: StoredSession;
  let queries: Query[];

  const repo: SessionRepo = {
    load: async () => ({ ...session }),
    save: async () => true,
  };

  /** A fake database in which this phone's cookie belongs to `id`, or to nobody. */
  const joinedAs = (id: string | null) => {
    const fake = fakeClient((query) =>
      query.table === "session_players"
        ? { data: id ? { id, display_name: "P", device_token_hash: hashDeviceToken(TOKEN) } : null }
        : { data: [{ id: "entry" }] },
    );
    admin.client = fake.client;
    queries = fake.queries;
  };
  const writes = () => queries.filter((query) => query.op !== "select");

  const open = (phase: Phase, deadline = Date.now() + 60_000) => {
    const game = state(phase);
    session = {
      id: SESSION,
      gameId: "g",
      status: "in_progress",
      version: 1,
      startedAt: null,
      state: { ...game, final: { ...game.final!, deadline } },
    } as StoredSession;
  };

  beforeEach(async () => {
    jar.clear();
    jar.set(playerCookieName(SESSION), TOKEN);
    const real = await vi.importActual<typeof import("@/lib/game/player-events")>(
      "@/lib/game/player-events",
    );
    const deps = { repo, publish: async () => {} };
    vi.mocked(submitFinalWager)
      .mockReset()
      .mockImplementation((credentials, wager) => real.submitFinalWager(credentials, wager, deps));
    vi.mocked(submitFinalAnswer)
      .mockReset()
      .mockImplementation((credentials, answer) => real.submitFinalAnswer(credentials, answer, deps));
  });

  it("forward a finalist's wager and answer, as this phone's player", async () => {
    const credentials = expect.objectContaining({ sessionId: SESSION, playerId: ADA, token: TOKEN });
    open("final_wagers");
    joinedAs(ADA);
    expect(await playerFinalWager(SESSION, 900)).toEqual({ ok: true });
    expect(submitFinalWager).toHaveBeenCalledWith(credentials, 900);
    open("final_clue");
    expect(await playerFinalAnswer(SESSION, "Nile")).toEqual({ ok: true });
    expect(submitFinalAnswer).toHaveBeenCalledWith(credentials, "Nile");
    expect(writes().map((query) => query.op)).toEqual(["insert", "update"]);
  });

  it("reject a player on $0 without writing", async () => {
    joinedAs(BROKE);
    const refused = { ok: false, reason: "not_eligible" };
    open("final_wagers");
    expect(await playerFinalWager(SESSION, 0)).toEqual(refused);
    open("final_clue");
    expect(await playerFinalAnswer(SESSION, "Nile")).toEqual(refused);
    expect(writes()).toEqual([]);
  });

  it("reject a late answer without writing", async () => {
    open("final_clue", Date.now() - 1);
    joinedAs(ADA);
    expect(await playerFinalAnswer(SESSION, "Nile")).toEqual({ ok: false, reason: "deadline_passed" });
    expect(writes()).toEqual([]);
  });

  // A pending phone's token matches no player row.
  it("reject a pending device, one without a cookie, and a bad session id", async () => {
    open("final_wagers");
    joinedAs(null);
    const refused = { ok: false, reason: "unknown_player" };
    expect(await playerFinalWager(SESSION, 1)).toEqual(refused);
    expect(await playerFinalAnswer(SESSION, "x")).toEqual(refused);
    expect(await playerFinalWager(42, 1)).toEqual(refused);
    expect(await playerFinalAnswer(42, "x")).toEqual(refused);
    jar.clear();
    joinedAs(ADA);
    expect(await playerFinalWager(SESSION, 1)).toEqual(refused);
    expect(await playerFinalAnswer(SESSION, "x")).toEqual(refused);
    expect(submitFinalWager).not.toHaveBeenCalled();
    expect(submitFinalAnswer).not.toHaveBeenCalled();
  });
});

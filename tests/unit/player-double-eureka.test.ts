import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playerDoubleEurekaWager, playerLockedWager } from "@/app/join/[code]/actions";
import { PlayerShell } from "@/app/join/[code]/player-shell";
import { wagerError } from "@/app/join/messages";
import {
  askLockedWager,
  DoubleEureka,
  LockedWagerText,
  submitEurekaWager,
} from "@/components/player/double-eureka";
import { parseWager, sendWager } from "@/components/player/wager-form";
import type { GameState, Phase } from "@/lib/game/engine";
import { hashDeviceToken, submitDoubleEurekaWager } from "@/lib/game/player-events";
import { playerCookieName } from "@/lib/game/player-session";
import { projectState, type PublicView } from "@/lib/game/projection";
import type { SessionRepo, StoredSession } from "@/lib/game/store";
import { fakeClient } from "./fake-supabase";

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
  submitDoubleEurekaWager: vi.fn(),
}));
const repo = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@/lib/game/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/game/store")>()),
  supabaseSessionRepo: () => repo.current,
}));

const SESSION = "00000000-0000-4000-8000-000000000001";
const PICKER = "00000000-0000-4000-8000-00000000000a";
const OTHER = "00000000-0000-4000-8000-00000000000b";
const TOKEN = "t".repeat(43);

/** A game with a Double Eureka! open on a board whose top value is 1,000. */
const state = (score = 0, phase: Phase = "double_eureka_wager", wager: number | null = null) =>
  ({
    phase,
    round: 1,
    roundCount: 1,
    finalRoundEnabled: false,
    categories: [{ id: "c1", round: 1, title: "Rivers" }],
    clues: [200, 1000].map((value, row) => ({
      id: `q${row}`,
      categoryId: "c1",
      round: 1,
      row,
      value,
      clueText: "SECRET-CLUE",
      answer: "SECRET-ANSWER",
      isDoubleEureka: row === 0,
      played: false,
    })),
    activeClueId: "q0",
    players: [
      { id: PICKER, name: "Ada", score, removed: false },
      { id: OTHER, name: "Bo", score: 5000, removed: false },
    ],
    lockedOutPlayerIds: [],
    buzz: null,
    doubleEureka: { playerId: PICKER, wager },
    final: null,
  }) as unknown as GameState;

const viewOf = (game: GameState): PublicView =>
  projectState(game, { sessionId: SESSION, version: 2 });

const stored = (game: GameState): SessionRepo => {
  let session = {
    id: SESSION,
    gameId: "g",
    status: "in_progress",
    version: 1,
    startedAt: null,
    state: game,
  } as StoredSession;
  return {
    load: async () => ({ ...session }),
    save: async (_id, expected, patch) => {
      if (session.version !== expected) return false;
      session = { ...session, ...patch };
      return true;
    },
  };
};

const joinedAs = (id: string | null) => {
  admin.client = fakeClient(() => ({
    data: id ? { id, display_name: "Ada", device_token_hash: hashDeviceToken(TOKEN) } : null,
  })).client;
};

const html = (view: PublicView) => renderToStaticMarkup(createElement(DoubleEureka, { view }));

describe("what the view says about a Double Eureka!", () => {
  it.each([
    [-400, 1000],
    [0, 1000],
    [600, 1000],
    [2600, 2600],
  ])("caps a picker on %d at %d, the engine's rule", (score, max) => {
    const view = viewOf(state(score));
    expect(view.doubleEureka).toEqual({ playerId: PICKER, maxWager: max });
    const markup = html(view);
    expect(markup).toContain(`From $0 to $${max.toLocaleString("en-US")}`);
    expect(markup).toContain("Lock in wager");
    expect(markup).not.toContain("SECRET");
  });

  it("never carries the locked amount", () => {
    const view = viewOf(state(3000, "double_eureka_clue", 1234));
    expect(view.doubleEureka).toEqual({ playerId: PICKER, maxWager: null });
    expect(JSON.stringify(view)).not.toContain("1234");
  });

  it("is absent before a picker is named, and once the host skips the clue", () => {
    const unnamed = { ...state(), doubleEureka: { playerId: null, wager: null } };
    expect(viewOf(unnamed)).not.toHaveProperty("doubleEureka");
    const skipped = { ...state(), phase: "board" as const, activeClueId: null, doubleEureka: null };
    expect(viewOf(skipped)).not.toHaveProperty("doubleEureka");
    expect(html(viewOf(skipped))).toBe("");
  });

  it("swaps the form for a locked notice, with no amount until the phone asks", () => {
    const markup = html(viewOf(state(0, "double_eureka_clue", 500)));
    expect(markup).not.toContain("<form");
    expect(markup).toContain("Your wager is locked.");
    expect(renderToStaticMarkup(createElement(LockedWagerText, { amount: 500 }))).toContain(
      "Your wager: $500, locked.",
    );
  });
});

describe("on the phone", () => {
  const phone = (playerId: string) =>
    renderToStaticMarkup(
      createElement(PlayerShell, {
        sessionId: SESSION,
        playerId,
        gameTitle: "Party",
        initialView: viewOf(state()),
      }),
    );

  it("gives the form to the picker only; others are told one is in play", () => {
    expect(phone(PICKER)).toContain("<form");
    expect(phone(OTHER)).not.toContain("<form");
    expect(phone(OTHER)).toContain("Double Eureka! A wager is being placed.");
  });

  it("passes the locked amount on, unless there is none or the phone moved on", async () => {
    const onAmount = vi.fn();
    askLockedWager(SESSION, onAmount, async () => 700);
    askLockedWager(SESSION, onAmount, async () => null);
    askLockedWager(SESSION, onAmount, async () => 800)();
    askLockedWager(SESSION, onAmount, async () => {
      throw new Error("offline");
    });
    await new Promise((resolve) => setTimeout(resolve));
    expect(onAmount).toHaveBeenCalledExactlyOnceWith(700);
  });
});

describe("sending the form", () => {
  const data = (value: string) => {
    const form = new FormData();
    form.set("wager", value);
    return form;
  };

  it("reads 0 as a wager, and blank as nothing", () => {
    expect(parseWager("0")).toBe(0);
    expect(parseWager("1000")).toBe(1000);
    expect(parseWager("  ")).toBeNull();
    expect(parseWager(null)).toBeNull();
  });

  it("does not send a blank, and reports a request that throws", async () => {
    const submit = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await sendWager(data(""), submit)).toMatch(/number/);
    expect(submit).not.toHaveBeenCalled();
    expect(await sendWager(data("5"), submit)).toMatch(/Try again/);
  });

  it("says nothing once locked, and gives the range when over the limit", async () => {
    const send = vi.fn().mockResolvedValueOnce({ ok: true });
    expect(await submitEurekaWager(SESSION, 1000, 1000, send)).toBeNull();
    expect(send).toHaveBeenCalledExactlyOnceWith(SESSION, 1000);
    send.mockResolvedValueOnce({ ok: false, reason: "invalid_wager" });
    expect(await submitEurekaWager(SESSION, 1000, 1001, send)).toBe(
      "Wager a whole number from $0 to $1,000.",
    );
  });

  it.each([
    ["wrong_phase", undefined, /already in, or the host moved on/],
    ["already_submitted", undefined, /already in/],
    ["rejected", "not_picker", /Only the player who picked/],
    ["rejected", "no_picker", /Only the player who picked/],
    ["unknown_player", undefined, /isn't in the game/],
    ["ended", undefined, /finished/],
    ["conflict", undefined, /Try again/],
  ] as const)("explains %s %s", (reason, code, message) => {
    expect(wagerError(reason, code, 0, 1000)).toMatch(message);
  });
});

describe("playerDoubleEurekaWager", () => {
  let session: SessionRepo;

  beforeEach(async () => {
    jar.clear();
    jar.set(playerCookieName(SESSION), TOKEN);
    const real = await vi.importActual<typeof import("@/lib/game/player-events")>(
      "@/lib/game/player-events",
    );
    vi.mocked(submitDoubleEurekaWager)
      .mockReset()
      .mockImplementation((credentials, wager) =>
        real.submitDoubleEurekaWager(credentials, wager, {
          repo: session,
          publish: async () => {},
        }),
      );
  });

  const open = (score = -200) => {
    session = stored(state(score));
    repo.current = session;
  };

  it.each([0, 1000])("locks %d from a picker with a negative score", async (wager) => {
    open();
    joinedAs(PICKER);
    expect(await playerDoubleEurekaWager(SESSION, wager)).toEqual({ ok: true });
    expect(submitDoubleEurekaWager).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: SESSION, playerId: PICKER, token: TOKEN }),
      wager,
    );
    expect(await playerLockedWager(SESSION)).toBe(wager);
    expect(await playerDoubleEurekaWager(SESSION, wager)).toMatchObject({ reason: "wrong_phase" });
  });

  it("refuses over the limit, then takes a valid wager", async () => {
    open();
    joinedAs(PICKER);
    expect(await playerDoubleEurekaWager(SESSION, 1001)).toEqual({
      ok: false,
      reason: "invalid_wager",
    });
    expect(await playerDoubleEurekaWager(SESSION, 900)).toEqual({ ok: true });
  });

  it("rejects a device that is not the picker's, and never shows it the amount", async () => {
    open();
    joinedAs(OTHER);
    expect(await playerDoubleEurekaWager(SESSION, 100)).toMatchObject({ code: "not_picker" });

    joinedAs(PICKER);
    await playerDoubleEurekaWager(SESSION, 700);
    joinedAs(OTHER);
    expect(await playerLockedWager(SESSION)).toBeNull();
  });

  // A pending phone's token matches no player row.
  it("rejects a pending device, one without a cookie, and a bad session id", async () => {
    open();
    joinedAs(null);
    const refused = { ok: false, reason: "unknown_player" };
    expect(await playerDoubleEurekaWager(SESSION, 100)).toEqual(refused);
    expect(await playerDoubleEurekaWager(42, 100)).toEqual(refused);
    expect(await playerLockedWager(SESSION)).toBeNull();
    expect(await playerLockedWager(42)).toBeNull();
    jar.clear();
    joinedAs(PICKER);
    expect(await playerDoubleEurekaWager(SESSION, 100)).toEqual(refused);
    expect(submitDoubleEurekaWager).not.toHaveBeenCalled();
  });
});

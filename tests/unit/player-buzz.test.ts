import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playerBuzz } from "@/app/join/[code]/actions";
import {
  buzzerState,
  BuzzerButton,
  buzzFailed,
  buzzFeedback,
  createTapGuard,
  holdPress,
  pressBuzzer,
  PRESS_MS,
  type BuzzerState,
} from "@/components/player/buzzer";
import { BUZZ_WINDOW_MS, createBuzzThrottle, MAX_BUZZES } from "@/lib/game/buzz-throttle";
import type { GameState, Phase } from "@/lib/game/engine";
import { buzz, hashDeviceToken } from "@/lib/game/player-events";
import { playerCookieName } from "@/lib/game/player-session";
import type { PublicView } from "@/lib/game/projection";
import type { SessionRepo, StoredSession } from "@/lib/game/store";
import { resetSound } from "@/lib/sound";
import { effectNotes } from "@/lib/sound-effects";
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
  buzz: vi.fn(),
}));

const SESSION = "00000000-0000-4000-8000-000000000001";
const TOKEN = "t".repeat(43);

const view = (changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: SESSION,
  version: 1,
  phase: "buzzers_open",
  round: 1,
  roundCount: 1,
  finalRoundEnabled: false,
  board: [],
  currentClue: null,
  buzz: null,
  lockedOutPlayerIds: [],
  players: [
    { id: "p1", name: "Ada", score: 0 },
    { id: "p2", name: "Bo", score: 0 },
  ],
  final: null,
  ...changes,
});

describe("buzzerState", () => {
  it("is open while buzzers are open", () => {
    expect(buzzerState(view(), "p1")).toBe("open");
  });

  it.each<Phase>(["board", "clue", "double_eureka_clue", "round_scoreboard"])(
    "is locked in %s",
    (phase) => {
      expect(buzzerState(view({ phase }), "p1")).toBe("locked");
    },
  );

  it("locks out only the wrong answerer when buzzers reopen", () => {
    const reopened = view({ lockedOutPlayerIds: ["p1"] });
    expect(buzzerState(reopened, "p1")).toBe("locked");
    expect(buzzerState(reopened, "p2")).toBe("open");
  });

  it("tells the winner and everyone else apart", () => {
    const won = view({ phase: "buzz_won", buzz: { playerId: "p1", name: "Ada" } });
    expect(buzzerState(won, "p1")).toBe("won");
    expect(buzzerState(won, "p2")).toBe("lost");
  });
});

describe("BuzzerButton", () => {
  const html = (state: BuzzerState, sending = false) =>
    renderToStaticMarkup(createElement(BuzzerButton, { state, sending, winnerName: "Ada" }));

  it.each<[BuzzerState, string, boolean]>([
    ["locked", "Locked", true],
    ["open", "BUZZ", false],
    ["won", "You buzzed first!", true],
    ["lost", "Ada", true],
  ])("shows the %s state", (state, label, disabled) => {
    expect(html(state)).toContain(`${label}</span></span></button>`);
    expect(html(state).includes('disabled=""')).toBe(disabled);
  });

  it("shows the lost state as a small line above the winner's name", () => {
    const lost = html("lost");
    expect(lost).toMatch(/<small[^>]*>Someone else got it<\/small>/);
    expect(lost.indexOf("Someone else got it")).toBeLessThan(lost.indexOf("Ada"));
    expect(lost).toContain('aria-label="Someone else got it: Ada"');
    expect(html("open")).not.toContain("aria-label");
  });

  it("keeps a 40-character name whole and as React text", () => {
    const name = "W".repeat(40);
    const lost = renderToStaticMarkup(createElement(BuzzerButton, { state: "lost", winnerName: name }));
    expect(lost).toContain(`${name}</span>`);
    expect(renderToStaticMarkup(createElement(BuzzerButton, { state: "lost", winnerName: "<b>x</b>" }))).toContain(
      "&lt;b&gt;x&lt;/b&gt;",
    );
  });

  it("renders an emoji name as one whole piece of text", () => {
    const lost = renderToStaticMarkup(createElement(BuzzerButton, { state: "lost", winnerName: "Ada 🎉" }));
    expect(lost).toContain("Ada 🎉</span>");
    expect(lost).toContain('aria-label="Someone else got it: Ada 🎉"');
  });

  it.each<BuzzerState>(["locked", "open", "won", "lost"])("never breaks or hyphenates words in the %s state", (state) => {
    const out = html(state);
    expect(out).toContain("[hyphens:none]");
    expect(out).toContain("[overflow-wrap:normal]");
    expect(out).not.toContain("break-words");
    expect(out).not.toContain("hyphens-auto");
  });

  it("shows a tap at once, without claiming a win", () => {
    expect(html("open", true)).toContain("Buzzing…");
    expect(html("open", true)).toContain('disabled=""');
    expect(html("open", true)).not.toContain("first");
  });

  it.each<BuzzerState>(["locked", "open", "won", "lost"])("pushes down and flashes white when pressed, %s", (state) => {
    // A very fast reply can change the state while the press still shows.
    const out = renderToStaticMarkup(createElement(BuzzerButton, { state, pressed: true, winnerName: "Ada" }));
    expect(out).toContain('data-pressed="true"');
    expect(out).toContain("translate-y-2");
    expect(out).toMatch(/data-testid="buzz-flash"[^>]*bg-white[^>]*motion-safe:animate-buzz-flash motion-reduce:hidden/);
    expect(html(state)).not.toMatch(/[\s"]translate-y-2/);
    expect(html(state)).not.toContain("buzz-flash");
  });

  it("shows the pressed state while sending", () => {
    const out = renderToStaticMarkup(createElement(BuzzerButton, { state: "open", sending: true, pressed: true }));
    expect(out).toContain("Buzzing…");
    expect(out).toContain("scale-95 brightness-75");
    expect(out).toContain("translate-y-2");
    expect(out).toContain("0_2px_0_var(--buzz-edge)");
  });
});

describe("holdPress", () => {
  afterEach(() => vi.useRealTimers());

  it("releases the press after PRESS_MS", () => {
    vi.useFakeTimers();
    const release = vi.fn();
    holdPress(release);
    vi.advanceTimersByTime(PRESS_MS - 1);
    expect(release).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("does nothing once cancelled", () => {
    vi.useFakeTimers();
    const release = vi.fn();
    holdPress(release)();
    vi.advanceTimersByTime(PRESS_MS);
    expect(release).not.toHaveBeenCalled();
  });
});

describe("pressing the open button", () => {
  const button = (state: BuzzerState) => renderToStaticMarkup(createElement(BuzzerButton, { state }));

  it("pushes down from styling alone, so a slow first tap is still felt at once", () => {
    expect(button("open")).toContain("enabled:active:translate-y-2");
  });

  it.each(["locked", "won", "lost"] as const)("does not push down when %s", (state) => {
    expect(button(state)).not.toContain("active:translate-y-2");
  });
});

describe("createTapGuard", () => {
  it("drops repeat taps until the result arrives, even after a failure", async () => {
    const once = createTapGuard();
    let fail!: (error: Error) => void;
    const send = vi.fn(() => new Promise<void>((_, reject) => (fail = reject)));
    const first = once(send);
    await once(send);
    expect(send).toHaveBeenCalledTimes(1);
    fail(new Error("offline"));
    await expect(first).rejects.toThrow("offline");
    const next = vi.fn(async () => {});
    await once(next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe("buzzFailed", () => {
  it.each([
    ["an accepted buzz", { ok: true }, false],
    ["a refused buzz", { ok: false, reason: "rejected", code: "already_buzzed" }, false],
    ["a rate-limited buzz", { ok: false, reason: "rate_limited" }, true],
    ["a lost race to save", { ok: false, reason: "conflict" }, true],
  ] as const)("reports %s", async (_name, result, failed) => {
    const send = vi.fn(async () => result);
    expect(await buzzFailed(SESSION, send)).toBe(failed);
    expect(send).toHaveBeenCalledExactlyOnceWith(SESSION);
  });

  it("reports a request that throws", async () => {
    const send = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await buzzFailed(SESSION, send)).toBe(true);
  });
});

describe("press feedback", () => {
  const tones = vi.fn();
  const param = () => ({ value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} });
  class FakeAudio {
    state = "running";
    currentTime = 0;
    destination = {};
    resume = async () => {};
    createGain = () => ({ gain: param(), connect: () => {} });
    createOscillator = () => {
      const frequency = param();
      return { frequency, connect: () => {}, start: () => tones(frequency.value), stop: () => {} };
    };
  }
  const pitches = (effect: "click" | "buzz") => effectNotes(effect).map((n) => [n.frequency]);
  const phone = (vibrate: unknown, audio: unknown) => {
    vi.stubGlobal("navigator", vibrate ? { vibrate } : {});
    vi.stubGlobal("AudioContext", audio);
  };

  beforeEach(() => {
    resetSound();
    tones.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetSound();
  });

  it("vibrates once and plays the click, not the buzz", () => {
    const vibrate = vi.fn();
    phone(vibrate, FakeAudio);
    buzzFeedback();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(80);
    expect(tones.mock.calls).toEqual(pitches("click"));
    expect(tones.mock.calls).not.toEqual(pitches("buzz"));
  });

  it("still plays the sound where there is no vibration, or it throws", () => {
    phone(undefined, FakeAudio);
    buzzFeedback();
    phone(() => {
      throw new Error("no");
    }, FakeAudio);
    buzzFeedback();
    expect(tones.mock.calls).toEqual([...pitches("click"), ...pitches("click")]);
  });

  it("still vibrates and sends the buzz where there is no audio", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const vibrate = vi.fn();
    phone(vibrate, undefined);
    const send = vi.fn(async () => ({ ok: true }) as Awaited<ReturnType<typeof playerBuzz>>);
    expect(await pressBuzzer(SESSION, send)).toBe(false);
    expect(send).toHaveBeenCalledExactlyOnceWith(SESSION);
    expect(vibrate).toHaveBeenCalledOnce();
  });

  it("still sends the buzz when sound is blocked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    phone(undefined, class {
      constructor() {
        throw new Error("blocked");
      }
    });
    const send = vi.fn(async () => ({ ok: true }) as Awaited<ReturnType<typeof playerBuzz>>);
    expect(await pressBuzzer(SESSION, send)).toBe(false);
    expect(send).toHaveBeenCalledExactlyOnceWith(SESSION);
    expect(tones).not.toHaveBeenCalled();
  });

  it("sends first, and gives feedback without waiting for the answer", () => {
    const order: string[] = [];
    const send = () => {
      order.push("send");
      return new Promise<never>(() => {});
    };
    void pressBuzzer(SESSION, send, () => void order.push("feedback"));
    expect(order).toEqual(["send", "feedback"]);
  });
});

describe("buzz throttle", () => {
  it("limits each player separately and recovers after the window", () => {
    let time = 0;
    const throttle = createBuzzThrottle(() => time);
    for (let i = 0; i < MAX_BUZZES; i++) expect(throttle.take("a")).toBe(true);
    expect(throttle.take("a")).toBe(false);
    expect(throttle.take("b")).toBe(true);
    time = BUZZ_WINDOW_MS;
    expect(throttle.take("a")).toBe(true);
  });
});

describe("playerBuzz", () => {
  let player = 0;
  let queries: Query[] = [];
  const found = (row: unknown) => {
    const fake = fakeClient(() => ({ data: row }));
    admin.client = fake.client;
    queries = fake.queries;
  };
  // A new id each time, so the shared throttle never carries over between tests.
  const joined = () => {
    const id = `player-${++player}`;
    found({ id, display_name: "Ada" });
    return id;
  };

  beforeEach(() => {
    jar.clear();
    jar.set(playerCookieName(SESSION), TOKEN);
    vi.mocked(buzz).mockReset().mockResolvedValue({ ok: true });
  });

  it("forwards the player resolved from the cookie", async () => {
    const id = joined();
    expect(await playerBuzz(SESSION)).toEqual({ ok: true });
    expect(buzz).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ sessionId: SESSION, playerId: id, token: TOKEN }),
    );
    expect(queries[0].calls).toContainEqual(["eq", "device_token_hash", hashDeviceToken(TOKEN)]);
    expect(queries[0].calls).toContainEqual(["is", "removed_at", null]);
  });

  it("passes on the entry point's refusal", async () => {
    joined();
    const late = { ok: false, reason: "rejected", code: "buzzers_closed" } as const;
    vi.mocked(buzz).mockResolvedValue(late);
    expect(await playerBuzz(SESSION)).toEqual(late);
  });

  // A pending phone's token is only on its rejoin request, and a removed
  // player's row is filtered out, so neither matches a player.
  it.each(["pending", "unknown", "removed"])("rejects a %s device", async () => {
    found(null);
    expect(await playerBuzz(SESSION)).toEqual({ ok: false, reason: "unknown_player" });
    expect(buzz).not.toHaveBeenCalled();
  });

  it("rejects a phone without a cookie, or a bad session id", async () => {
    joined();
    expect(await playerBuzz(42)).toEqual({ ok: false, reason: "unknown_player" });
    jar.clear();
    expect(await playerBuzz(SESSION)).toEqual({ ok: false, reason: "unknown_player" });
    expect(buzz).not.toHaveBeenCalled();
  });

  it("gives two concurrent buzzes exactly one winner through the real claim", async () => {
    const real = await vi.importActual<typeof import("@/lib/game/player-events")>(
      "@/lib/game/player-events",
    );
    const ids = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"];
    let resolved = 0;
    admin.client = fakeClient((query) =>
      query.calls.some(([method, columns]) => method === "select" && columns === "id, display_name")
        ? { data: { id: ids[resolved++], display_name: "Ada" } }
        : { data: { device_token_hash: hashDeviceToken(TOKEN) } },
    ).client;

    let session: StoredSession = {
      id: SESSION,
      gameId: "g",
      status: "in_progress",
      version: 1,
      startedAt: null,
      state: {
        phase: "buzzers_open",
        players: ids.map((id) => ({ id, name: id, score: 0, removed: false })),
        lockedOutPlayerIds: [],
        buzz: null,
      } as unknown as GameState,
    };
    const repo: SessionRepo = {
      load: async () => ({ ...session }),
      save: async (_id, expected, patch, phase) => {
        if (session.version !== expected || (phase && session.state.phase !== phase)) return false;
        session = { ...session, ...patch };
        return true;
      },
    };
    const publish = vi.fn(async () => {});
    vi.mocked(buzz).mockImplementation((credentials) => real.buzz(credentials, { repo, publish }));

    const results = await Promise.all([playerBuzz(SESSION), playerBuzz(SESSION)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "already_buzzed" });
    expect(ids).toContain(session.state.buzz?.playerId);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("stops a flood before it reaches the entry point", async () => {
    joined();
    const results = await Promise.all(
      Array.from({ length: MAX_BUZZES + 3 }, () => playerBuzz(SESSION)),
    );
    expect(results.filter((r) => !r.ok)).toHaveLength(3);
    expect(buzz).toHaveBeenCalledTimes(MAX_BUZZES);
  });
});

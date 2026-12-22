import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ClueReveal } from "@/components/clue-reveal";
import { createInitialState, reduceGame, type GameEvent, type GameState } from "@/lib/game/engine";
import { ControlCluePanel } from "@/components/control-clue-panel";
import { enabledControls } from "@/lib/game/control";
import { HOST_CLUE_IMAGE_LINK_SECONDS, loadHostView } from "@/lib/game/host-view";
import { projectState } from "@/lib/game/projection";
import { CLUE_IMAGE_LINK_SECONDS, loadPublicView } from "@/lib/game/public-view";
import { watchSession } from "@/lib/game/watch-session";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));

const STAMP = "2026-12-21T00:00:00Z";
const SESSION = "00000000-0000-4000-8000-000000000002";
const PATH = "game-1/photo.png";
const SIGNED = "https://signed.test/clue-media/photo.png?token=abc";

/** A game whose clue cat-1-2 (and the Double Eureka! clue cat-0-4) carry a picture. */
function start(): GameState {
  const categories = ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
    id: `cat-${position}`,
    game_id: "game-1",
    round: 1 as const,
    position,
    title: `Category ${position}`,
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`,
      category_id: category.id,
      row,
      value: (row + 1) * 200,
      clue_text: `TEXT-${category.id}-${row}`,
      answer: "SECRET",
      is_double_eureka: row === 4 && category.position === 0,
      image_path: ["cat-1-2", "cat-0-4"].includes(`${category.id}-${row}`) ? PATH : null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: false },
    categories,
    clues,
    finalRound: null,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => {
    const result = reduceGame(current, event);
    if (!result.ok) throw new Error(result.error.message);
    return result.state;
  }, state);
}

const board = () =>
  play(
    start(),
    { type: "player_joined", playerId: "p1", name: "Ada" },
    { type: "show_how_to_play" },
    { type: "begin_round" },
  );

describe("clue image in the launch snapshot", () => {
  it("keeps each clue's storage path, and null where there is no picture", () => {
    const { clues } = start();
    expect(clues.find((c) => c.id === "cat-1-2")?.imagePath).toBe(PATH);
    expect(clues.find((c) => c.id === "cat-1-1")?.imagePath).toBeNull();
  });
});

describe("projection of the clue picture", () => {
  it("has no image field before the clue is selected, and never any path", () => {
    const view = projectState(board(), { sessionId: "s", version: 1, clueImageUrl: SIGNED });
    expect(view.currentClue).toBeNull();
    expect(JSON.stringify(view)).not.toContain("photo.png");
    expect(JSON.stringify(view)).not.toContain("imagePath");
  });

  it("carries the signed link only while that clue is on screen", () => {
    const clue = play(board(), { type: "select_clue", clueId: "cat-1-2" });
    const withLink = projectState(clue, { sessionId: "s", version: 1, clueImageUrl: SIGNED });
    expect(withLink.currentClue?.imageUrl).toBe(SIGNED);
    expect(JSON.stringify(withLink)).not.toContain("imagePath");
    expect(JSON.stringify(withLink)).not.toContain(PATH);
    const without = projectState(clue, { sessionId: "s", version: 1 });
    expect(without.currentClue).not.toHaveProperty("imageUrl");
  });

  it("hides a Double Eureka! clue and its picture until the wager is in", () => {
    const wager = play(
      board(),
      { type: "select_clue", clueId: "cat-0-4" },
      { type: "choose_picker", playerId: "p1" },
    );
    const view = projectState(wager, { sessionId: "s", version: 1, clueImageUrl: SIGNED });
    expect(view.currentClue).toBeNull();
    expect(JSON.stringify(view)).not.toContain(SIGNED);
  });
});

describe("loading the public view with a picture", () => {
  function setup(state: GameState, sign: ReturnType<typeof vi.fn>) {
    const { client } = fakeClient((query: Query) =>
      query.table === "live_sessions"
        ? { data: { id: SESSION, game_id: "game-1", status: "in_progress", state, version: 2 } }
        : { data: [] },
    );
    const admin = Object.assign(client, { storage: { from: vi.fn(() => ({ createSignedUrl: sign })) } });
    return admin as typeof client & { storage: { from: ReturnType<typeof vi.fn> } };
  }
  const signer = () => vi.fn(async () => ({ data: { signedUrl: SIGNED }, error: null }));
  const clueState = () => play(board(), { type: "select_clue", clueId: "cat-1-2" });

  it("signs only the clue on screen, briefly, from the private bucket, for the TV", async () => {
    const sign = signer();
    const admin = setup(clueState(), sign);
    const view = await loadPublicView(SESSION, admin, { images: true });
    expect(view?.currentClue?.imageUrl).toBe(SIGNED);
    expect(admin.storage.from).toHaveBeenCalledWith("clue-media");
    expect(sign).toHaveBeenCalledExactlyOnceWith(PATH, CLUE_IMAGE_LINK_SECONDS);
    expect(CLUE_IMAGE_LINK_SECONDS).toBeLessThanOrEqual(10 * 60);
  });

  it("never signs for phones, the host or the broadcast (the default)", async () => {
    const sign = signer();
    const view = await loadPublicView(SESSION, setup(clueState(), sign));
    expect(sign).not.toHaveBeenCalled();
    expect(view?.currentClue).not.toHaveProperty("imageUrl");
  });

  it("never signs before a clue is shown, or for a hidden Double Eureka! clue", async () => {
    const sign = signer();
    expect((await loadPublicView(SESSION, setup(board(), sign), { images: true }))?.currentClue).toBeNull();
    const wager = play(board(), { type: "select_clue", clueId: "cat-0-4" }, { type: "choose_picker", playerId: "p1" });
    await loadPublicView(SESSION, setup(wager, sign), { images: true });
    expect(sign).not.toHaveBeenCalled();
  });

  it("does not sign a clue that has no picture", async () => {
    const sign = signer();
    const state = play(board(), { type: "select_clue", clueId: "cat-1-1" });
    const view = await loadPublicView(SESSION, setup(state, sign), { images: true });
    expect(sign).not.toHaveBeenCalled();
    expect(view?.currentClue).not.toHaveProperty("imageUrl");
  });

  it("treats a session saved before pictures existed as having none", async () => {
    const sign = signer();
    const old = clueState();
    const legacy = { ...old, clues: old.clues.map(({ imagePath, ...rest }) => (void imagePath, rest)) } as GameState;
    const view = await loadPublicView(SESSION, setup(legacy, sign), { images: true });
    expect(sign).not.toHaveBeenCalled();
    expect(view?.currentClue?.text).toBe("TEXT-cat-1-2");
  });

  it("still shows the clue, without a picture, when signing fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const sign = vi.fn(async () => ({ data: null, error: { message: "nope" } }));
    const view = await loadPublicView(SESSION, setup(clueState(), sign), { images: true });
    expect(view?.currentClue?.text).toBe("TEXT-cat-1-2");
    expect(view?.currentClue).not.toHaveProperty("imageUrl");
    error.mockRestore();
  });
});

describe("the host's picture", () => {
  const hostSetup = (state: GameState, sign: ReturnType<typeof vi.fn>) =>
    setupWith(state, sign);
  function setupWith(state: GameState, sign: ReturnType<typeof vi.fn>) {
    const { client } = fakeClient((query: Query) =>
      query.table === "live_sessions"
        ? { data: { id: SESSION, game_id: "game-1", status: "in_progress", state, version: 2 } }
        : { data: null },
    );
    return Object.assign(client, { storage: { from: vi.fn(() => ({ createSignedUrl: sign })) } });
  }
  const sign = () => vi.fn(async () => ({ data: { signedUrl: SIGNED }, error: null }));
  const clueState = () => play(board(), { type: "select_clue", clueId: "cat-1-2" });

  it("signs the on-screen clue briefly with the host's own client", async () => {
    const signer = sign();
    const client = hostSetup(clueState(), signer);
    const view = await loadHostView(client, SESSION);
    expect(view?.clueImageUrl).toBe(SIGNED);
    expect(client.storage.from).toHaveBeenCalledWith("clue-media");
    expect(signer).toHaveBeenCalledExactlyOnceWith(PATH, HOST_CLUE_IMAGE_LINK_SECONDS);
    expect(HOST_CLUE_IMAGE_LINK_SECONDS).toBeLessThanOrEqual(10 * 60);
  });

  it("signs nothing without a clue, without a picture, or for a hidden Double Eureka! clue", async () => {
    const signer = sign();
    expect((await loadHostView(hostSetup(board(), signer), SESSION))?.clueImageUrl).toBeUndefined();
    const plain = play(board(), { type: "select_clue", clueId: "cat-1-1" });
    expect((await loadHostView(hostSetup(plain, signer), SESSION))?.clueImageUrl).toBeUndefined();
    const wager = play(board(), { type: "select_clue", clueId: "cat-0-4" }, { type: "choose_picker", playerId: "p1" });
    expect((await loadHostView(hostSetup(wager, signer), SESSION))?.clueImageUrl).toBeUndefined();
    expect(signer).not.toHaveBeenCalled();
  });

  it("still loads, without a thumbnail, when the owner cannot sign it (removed or not theirs)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => ({ data: null, error: { message: "Object not found" } }));
    const view = await loadHostView(hostSetup(clueState(), failing), SESSION);
    expect(view?.state.activeClueId).toBe("cat-1-2");
    expect(view?.clueImageUrl).toBeUndefined();
    error.mockRestore();
  });

  it("renders the thumbnail only when there is a link", () => {
    const state = clueState();
    const html = (imageUrl?: string) =>
      renderToStaticMarkup(
        createElement(ControlCluePanel, {
          category: "Trees",
          value: 400,
          clueText: "clue",
          answer: "answer",
          imageUrl,
          doubleEureka: null,
          players: [],
          buzzWinner: null,
          buzzersOpen: false,
          controls: enabledControls(state),
          pending: false,
          onOpen: () => {},
          onClose: () => {},
          onPick: () => {},
          onJudge: () => {},
          onSkip: () => {},
        }),
      );
    expect(html(SIGNED)).toContain('data-testid="host-clue-image"');
    expect(html(SIGNED)).toContain("signed.test");
    expect(html()).not.toContain("host-clue-image");
  });
});

describe("the TV asks for pictures, nobody else", () => {
  function run(images?: boolean) {
    const channel = { on: () => channel, subscribe: () => channel };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({}));
    const stop = watchSession("s1", {
      supabase: { channel: () => channel, removeChannel: vi.fn() },
      page: Object.assign(new EventTarget(), { visibilityState: "visible" }),
      network: new EventTarget(),
      fetch: fetcher,
      onView: () => {},
      images,
    });
    stop();
    return fetcher.mock.calls[0][0];
  }
  it("adds ?display=1 only when asked", () => {
    expect(run()).toBe("/api/sessions/s1/view");
    expect(run(true)).toBe("/api/sessions/s1/view?display=1");
  });
});

describe("ClueReveal picture", () => {
  const props = {
    clueId: "c1",
    category: "Trees",
    value: 400,
    text: "This tree sheds its needles",
    buzzers: "closed" as const,
    winner: null,
    animate: false,
  };
  it("shows the picture above the text, scaled to fit with a 14px radius", () => {
    const html = renderToStaticMarkup(createElement(ClueReveal, { ...props, imageUrl: SIGNED }));
    expect(html).toContain('data-testid="clue-image"');
    expect(html).toContain("object-contain");
    expect(html).toContain("rounded-[14px]");
    expect(html.indexOf("clue-image")).toBeLessThan(html.indexOf("This tree sheds"));
  });
  it("renders no image element without one", () => {
    expect(renderToStaticMarkup(createElement(ClueReveal, props))).not.toContain("<img");
  });
});

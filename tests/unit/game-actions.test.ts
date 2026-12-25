import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
const client = {};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const duplicateGame = vi.fn();
vi.mock("@/lib/games/duplicate-game", () => ({ duplicateGame }));
const deleteGame = vi.fn();
vi.mock("@/lib/games/delete-game", () => ({ deleteGame }));

const findActiveSession = vi.fn();
vi.mock("@/lib/game/launch-game", () => ({ findActiveSession }));
const load = vi.fn();
vi.mock("@/lib/game/store", () => ({ supabaseSessionRepo: () => ({ load }) }));
const endSessionAction = vi.fn();
vi.mock("@/app/games/[gameId]/control/actions", () => ({ endSessionAction }));

const { duplicateGameAction, deleteGameAction, endGameAction } = await import("@/app/games/actions");

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
  duplicateGame.mockResolvedValue({ ok: true, gameId: "game-2" });
  deleteGame.mockResolvedValue({ ok: true });
});

describe("My Games actions", () => {
  it("refuses a signed-out visitor before touching any game", async () => {
    getSignedInHost.mockResolvedValue(null);
    expect(await duplicateGameAction("game-1")).toEqual({ status: "signed_out" });
    expect(await deleteGameAction("game-1")).toEqual({ status: "signed_out" });
    expect(duplicateGame).not.toHaveBeenCalled();
    expect(deleteGame).not.toHaveBeenCalled();
  });

  it("refuses an id that is not a string", async () => {
    expect(await duplicateGameAction({ id: "game-1" })).toMatchObject({ status: "error" });
    expect(await deleteGameAction(undefined)).toMatchObject({ status: "error" });
    expect(duplicateGame).not.toHaveBeenCalled();
    expect(deleteGame).not.toHaveBeenCalled();
  });

  it("refreshes My Games after a duplicate or a delete", async () => {
    expect(await duplicateGameAction("game-1")).toEqual({ status: "done" });
    expect(await deleteGameAction("game-1")).toEqual({ status: "done" });
    expect(deleteGame).toHaveBeenCalledWith(client, "game-1", "host-1");
    expect(revalidatePath.mock.calls).toEqual([["/games"], ["/games"]]);
  });

  it("shows a message when saving fails", async () => {
    duplicateGame.mockResolvedValue({ ok: false, reason: "failed" });
    deleteGame.mockResolvedValue({ ok: false, reason: "failed" });
    expect(await duplicateGameAction("game-1")).toMatchObject({ message: expect.stringMatching(/duplicated/) });
    expect(await deleteGameAction("game-1")).toMatchObject({ message: expect.stringMatching(/deleted/) });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refreshes the list when the game to delete is already gone", async () => {
    deleteGame.mockResolvedValue({ ok: false, reason: "not_found" });
    expect(await deleteGameAction("game-1")).toMatchObject({ message: expect.stringMatching(/couldn't be found/) });
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });
});

describe("endGameAction", () => {
  beforeEach(() => {
    findActiveSession.mockResolvedValue({ id: "session-1" });
    load.mockResolvedValue({ version: 7 });
    endSessionAction.mockResolvedValue({ ok: true, version: 8 });
  });

  it("ends the game's running session at its current version and refreshes the list", async () => {
    expect(await endGameAction("game-1")).toEqual({ status: "done" });
    expect(findActiveSession).toHaveBeenCalledWith(client, "game-1");
    expect(endSessionAction).toHaveBeenCalledWith("session-1", 7);
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });

  it("refuses a signed-out visitor or a bad id before looking for a session", async () => {
    expect(await endGameAction({ id: "game-1" })).toMatchObject({ status: "error" });
    getSignedInHost.mockResolvedValue(null);
    expect(await endGameAction("game-1")).toEqual({ status: "signed_out" });
    expect(findActiveSession).not.toHaveBeenCalled();
    expect(endSessionAction).not.toHaveBeenCalled();
  });

  it("ends nothing when the host can see no running session (ended elsewhere, or not theirs)", async () => {
    findActiveSession.mockResolvedValue(null);
    expect(await endGameAction("game-1")).toEqual({ status: "done" });
    expect(endSessionAction).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });

  it("treats a session ended in another tab as done", async () => {
    endSessionAction.mockResolvedValue({ ok: false, reason: "ended" });
    expect(await endGameAction("game-1")).toEqual({ status: "done" });
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });

  it("shows a message when the session can't be ended", async () => {
    endSessionAction.mockResolvedValue({ ok: false, reason: "conflict" });
    expect(await endGameAction("game-1")).toMatchObject({ message: expect.stringMatching(/ended/) });
    findActiveSession.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await endGameAction("game-1")).toMatchObject({ status: "error" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

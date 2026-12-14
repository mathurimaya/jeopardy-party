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

const { duplicateGameAction, deleteGameAction } = await import("@/app/games/actions");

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

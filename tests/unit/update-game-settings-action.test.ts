import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const updateGameSettings = vi.fn();
vi.mock("@/lib/games/update-settings", () => ({ updateGameSettings }));

const { updateGameSettingsAction } = await import("@/app/games/[gameId]/edit/actions");

const form = () => {
  const data = new FormData();
  data.set("gameId", "g1");
  data.set("name", "Night");
  data.set("date", "2026-12-24");
  data.set("finalRound", "true");
  return data;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
});

describe("updateGameSettingsAction", () => {
  it("refuses a signed-out visitor before touching the game", async () => {
    getSignedInHost.mockResolvedValue(null);
    expect(await updateGameSettingsAction(idle, form())).toEqual({ status: "signed_out" });
    expect(updateGameSettings).not.toHaveBeenCalled();
  });

  it("passes only the form's gameId, name, date and finalRound, and refreshes the page and My Games", async () => {
    updateGameSettings.mockResolvedValue({ ok: true });
    const data = form();
    data.set("host_id", "someone-else");
    expect(await updateGameSettingsAction(idle, data)).toEqual({ status: "saved" });
    expect(updateGameSettings).toHaveBeenCalledWith({}, "g1", { name: "Night", date: "2026-12-24", finalRound: "true" });
    expect(revalidatePath).toHaveBeenCalledWith("/games/[gameId]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });

  it("reports a foreign game as not found", async () => {
    updateGameSettings.mockResolvedValue({ ok: false, reason: "not_found" });
    expect(await updateGameSettingsAction(idle, form())).toMatchObject({ status: "error", reason: "not_found" });
    expect(revalidatePath).not.toHaveBeenCalledWith("/games");
  });

  it("reports a live game and an invalid field", async () => {
    updateGameSettings.mockResolvedValue({ ok: false, reason: "live", message: "Live." });
    expect(await updateGameSettingsAction(idle, form())).toEqual({ status: "error", reason: "live", message: "Live." });
    updateGameSettings.mockResolvedValue({ ok: false, reason: "invalid", field: "name", message: "Bad name." });
    expect(await updateGameSettingsAction(idle, form())).toMatchObject({ status: "error", reason: "invalid", field: "name" });
  });
});

import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const findActiveSession = vi.fn();
const loadBoard = vi.fn();

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
  redirect: () => {
    throw new Error("redirect");
  },
}));
vi.mock("@/app/(auth)/sign-in/actions", () => ({ signOut: async () => {} }));
vi.mock("@/components/host/host-top-bar", () => ({ HostTopBar: () => null }));
vi.mock("@/lib/auth/session", () => ({ getSignedInHost: async () => ({ email: "host@example.test" }) }));
vi.mock("@/lib/board/load", () => ({ loadBoard: (...args: unknown[]) => loadBoard(...args) }));
vi.mock("@/lib/game/launch-game", () => ({ findActiveSession: (...args: unknown[]) => findActiveSession(...args) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/app/games/[gameId]/edit/board-editor", () => ({ BoardEditor: () => createElement("div", null, "EDITOR") }));
vi.mock("@/app/games/[gameId]/launch-button", () => ({ LaunchButton: () => null }));

async function renderPage(): Promise<string> {
  const { default: GamePage } = await import("@/app/games/[gameId]/page");
  const suspense = GamePage({ params: Promise.resolve({ gameId: "abc" }) }) as ReactElement<{ children: ReactElement }>;
  const inner = suspense.props.children as ReactElement<unknown> & { type: (p: unknown) => Promise<ReactElement> };
  const tree = await inner.type(inner.props);
  return renderToStaticMarkup(tree);
}

describe("game page live gate", () => {
  beforeEach(() => {
    findActiveSession.mockReset();
    loadBoard.mockReset();
    loadBoard.mockResolvedValue({
      game: { id: "abc", name: "Night", scheduled_date: "2099-01-02", round_count: 2, final_round_enabled: true },
    });
  });

  it("shows the live message and no editor while a session is unended", async () => {
    findActiveSession.mockResolvedValue({ id: "s1", join_code: "ABCD", status: "lobby" });
    const html = await renderPage();
    expect(html).toContain("This game is live. End the game to edit it.");
    expect(html).toContain('href="/games/abc/control"');
    expect(html).not.toContain("EDITOR");
  });

  it("404s for a game that is not found or not the host's own", async () => {
    loadBoard.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("notFound");
  });

  it("shows the editor once no session is active", async () => {
    findActiveSession.mockResolvedValue(null);
    const html = await renderPage();
    expect(html).toContain("EDITOR");
    expect(html).not.toContain("This game is live");
  });
});

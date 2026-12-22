import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

async function run(gameId: string): Promise<void> {
  const { default: EditBoardRedirect } = await import("@/app/games/[gameId]/edit/page");
  const suspense = EditBoardRedirect({ params: Promise.resolve({ gameId }) }) as ReactElement<{ children: ReactElement }>;
  const inner = suspense.props.children as ReactElement<unknown> & { type: (p: unknown) => Promise<unknown> };
  await inner.type(inner.props);
}

describe("old board editor URL", () => {
  it("redirects /games/[gameId]/edit to the game page, from the route param only", async () => {
    await expect(run("abc")).rejects.toThrow("NEXT_REDIRECT /games/abc");
  });

  it("cannot be steered to another site by a hostile id", async () => {
    await expect(run("//evil.test")).rejects.toThrow("NEXT_REDIRECT /games/%2F%2Fevil.test");
  });
});

import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { confirmRejoinAction, denyRejoinAction } from "@/app/games/[gameId]/control/actions";
import {
  decideRejoin,
  fetchPendingRejoins,
  PendingRejoinList,
} from "@/components/host/pending-rejoins";
import { GET } from "@/app/games/[gameId]/control/rejoins/route";
import { getSignedInHost } from "@/lib/auth/session";
import { listPendingRejoins } from "@/lib/game/rejoin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/db";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSignedInHost: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/app/games/[gameId]/control/actions", () => ({
  confirmRejoinAction: vi.fn(),
  denyRejoinAction: vi.fn(),
}));

const SESSION = "00000000-0000-4000-8000-000000000001";
const GAME = "00000000-0000-4000-8000-000000000004";
const HOST = "00000000-0000-4000-8000-00000000000a";

const REQUESTS = [
  { id: "r1", name: "Sam" },
  { id: "r2", name: "Alex" },
];

/** Every element in the tree with the given tag. */
function elements(node: ReactNode, tag: string): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap((child) => elements(child, tag));
  if (!isValidElement(node)) return [];
  const props = node.props as Record<string, unknown>;
  const own = node.type === tag ? [props] : [];
  return [...own, ...elements(props.children as ReactNode, tag)];
}

const list = (requests = REQUESTS, onDecide = vi.fn()) =>
  createElement(PendingRejoinList, { requests, pending: false, onDecide });

describe("PendingRejoinList", () => {
  it("renders one row per pending request", () => {
    const html = renderToStaticMarkup(list());
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain("<strong>Sam</strong> wants to rejoin from a new phone");
    expect(html).toContain("<strong>Alex</strong>");
  });

  it("renders nothing when nothing is waiting", () => {
    expect(renderToStaticMarkup(list([]))).toBe("");
  });

  it("passes the request ID and the answer to the handler", () => {
    const onDecide = vi.fn();
    const buttons = elements(PendingRejoinList({ requests: REQUESTS, pending: false, onDecide }), "button");
    expect(buttons).toHaveLength(4);
    (buttons[0].onClick as () => void)();
    (buttons[3].onClick as () => void)();
    expect(onDecide.mock.calls).toEqual([
      ["r1", true],
      ["r2", false],
    ]);
  });
});

describe("decideRejoin", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls the matching server function with the request ID", async () => {
    vi.mocked(confirmRejoinAction).mockResolvedValue({ ok: true });
    vi.mocked(denyRejoinAction).mockResolvedValue({ ok: true });
    expect(await decideRejoin("r1", true)).toBe("done");
    expect(confirmRejoinAction).toHaveBeenCalledWith("r1");
    expect(denyRejoinAction).not.toHaveBeenCalled();
    expect(await decideRejoin("r2", false)).toBe("done");
    expect(denyRejoinAction).toHaveBeenCalledWith("r2");
  });

  it("clears a request answered in another tab, and keeps one that failed", async () => {
    vi.mocked(confirmRejoinAction).mockResolvedValueOnce({ ok: false, reason: "resolved" });
    expect(await decideRejoin("r1", true)).toBe("done");
    vi.mocked(confirmRejoinAction).mockResolvedValueOnce({ ok: false, reason: "failed" });
    expect(await decideRejoin("r1", true)).toBe("failed");
    vi.mocked(confirmRejoinAction).mockRejectedValueOnce(new Error("offline"));
    expect(await decideRejoin("r1", true)).toBe("failed");
  });
});

describe("fetchPendingRejoins", () => {
  const reply = (body: unknown, init: { status?: number; redirected?: boolean } = {}) => {
    const response = Response.json(body, { status: init.status ?? 200 });
    Object.defineProperty(response, "redirected", { value: init.redirected ?? false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  };

  it("returns the requests, or null when they can't be read", async () => {
    reply({ requests: REQUESTS });
    expect(await fetchPendingRejoins("/x")).toEqual(REQUESTS);
    reply({}, { status: 500 });
    expect(await fetchPendingRejoins("/x")).toBeNull();
    reply({ requests: [] }, { redirected: true });
    expect(await fetchPendingRejoins("/x")).toBeNull();
    vi.unstubAllGlobals();
  });
});

type Row = Record<string, unknown>;

/** Just enough of the query builder for the reads the list makes. */
function readDb(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    let rows = tables[table];
    const match = (column: string, value: unknown) => {
      rows = rows.filter((row) => row[column] === value);
      return chain;
    };
    const chain = {
      select: () => chain,
      eq: match,
      is: match,
      order: (column: string) => {
        rows = [...rows].sort((a, b) => Number(a[column]) - Number(b[column]));
        return chain;
      },
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (done: (value: unknown) => void) => done({ data: rows, error: null }),
    };
    return chain;
  };
  return { from } as unknown as SupabaseClient<Database>;
}

describe("listPendingRejoins", () => {
  const request = (id: string, player: string, at: number, resolution = "pending") => ({
    id,
    session_id: SESSION,
    player_id: player,
    device_token_hash: "secret-hash",
    requested_at: at,
    resolution,
  });
  const player = (id: string, name: string, removed: string | null = null) => ({
    id,
    session_id: SESSION,
    display_name: name,
    removed_at: removed,
  });
  const deps = (ended: string | null = null, hostId = HOST) => ({
    supabase: readDb({
      games: [{ id: GAME, host_id: HOST }],
      live_sessions: [{ id: SESSION, game_id: GAME, ended_at: ended }],
      session_players: [player("p1", "Sam"), player("p2", "Alex"), player("p3", "Gone", "yesterday")],
      session_rejoin_requests: [
        request("r2", "p2", 2),
        request("r1", "p1", 1),
        request("r3", "p3", 3),
        request("r4", "p1", 4, "denied"),
      ],
    }),
    getHost: async () => ({ id: hostId, email: null }),
  });

  it("lists waiting requests for present players, oldest first, without the hash", async () => {
    expect(await listPendingRejoins(SESSION, deps())).toEqual({
      ok: true,
      requests: [
        { id: "r1", name: "Sam" },
        { id: "r2", name: "Alex" },
      ],
    });
  });

  it("refuses a signed-out visitor and another host", async () => {
    expect(await listPendingRejoins(SESSION, { ...deps(), getHost: async () => null })).toEqual({
      ok: false,
      reason: "signed_out",
    });
    expect(await listPendingRejoins(SESSION, deps(null, "someone-else"))).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await listPendingRejoins(null, deps())).toEqual({ ok: false, reason: "not_found" });
  });

  it("answers the panel's poll without letting it be cached", async () => {
    const poll = () => GET(new NextRequest(`http://localhost/games/${GAME}/control/rejoins?session=${SESSION}`));
    const signedIn = async () => ({ id: HOST, email: null });
    vi.mocked(createClient).mockResolvedValue(deps().supabase as Awaited<ReturnType<typeof createClient>>);

    vi.mocked(getSignedInHost).mockImplementation(signedIn);
    const found = await poll();
    expect(found.status).toBe(200);
    expect(found.headers.get("Cache-Control")).toBe("no-store");
    expect((await found.json()).requests).toHaveLength(2);

    vi.mocked(getSignedInHost).mockResolvedValue(null);
    expect((await poll()).status).toBe(401);
    vi.mocked(getSignedInHost).mockResolvedValue({ id: "someone-else", email: null });
    expect((await poll()).status).toBe(404);

    vi.mocked(getSignedInHost).mockImplementation(signedIn);
    vi.mocked(createClient).mockRejectedValue(new Error("down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await poll()).status).toBe(500);
    log.mockRestore();
  });

  it("is empty once the session has ended", async () => {
    expect(await listPendingRejoins(SESSION, deps("yesterday"))).toEqual({ ok: true, requests: [] });
  });
});

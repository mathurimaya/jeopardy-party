import type { NextRequest } from "next/server";
import { listPendingRejoins } from "@/lib/game/rejoin";

/**
 * HOST ONLY: the rejoin requests the control panel polls for. A Route Handler,
 * not a Server Function, so polling never queues in front of the host's clicks.
 */
export async function GET(request: NextRequest) {
  // Read first: it keeps this out of prerendering.
  const sessionId = request.nextUrl.searchParams.get("session");
  const headers = { "Cache-Control": "no-store" };

  try {
    const result = await listPendingRejoins(sessionId);
    if (result.ok) return Response.json({ requests: result.requests }, { headers });
    return Response.json({}, { status: result.reason === "signed_out" ? 401 : 404, headers });
  } catch (error) {
    console.error("[rejoins]", error instanceof Error ? error.message : error);
    return Response.json({}, { status: 500, headers });
  }
}

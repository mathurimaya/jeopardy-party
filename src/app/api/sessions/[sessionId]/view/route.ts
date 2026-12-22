import { connection } from "next/server";
import { loadPublicView } from "@/lib/game/public-view";

/**
 * The answer-free view of one session, for the TV and phones to reload. Public:
 * it returns only the projection, and the session id cannot be guessed.
 */
export async function GET(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  await connection();
  const { sessionId } = await context.params;
  const headers = { "Cache-Control": "no-store" };

  try {
    // Only the TV asks for pictures (?display=1); phones never get a link.
    const images = new URL(request.url).searchParams.get("display") === "1";
    const view = await loadPublicView(sessionId, undefined, { images });
    if (!view) return Response.json({ error: "not_found" }, { status: 404, headers });
    return Response.json(view, { headers });
  } catch (error) {
    console.error("[view]", error instanceof Error ? error.message : error);
    return Response.json({ error: "unavailable" }, { status: 500, headers });
  }
}

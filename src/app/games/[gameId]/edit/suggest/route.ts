/**
 * Asks the AI for a suggestion on behalf of the board editor, by way of the
 * functions in ../ai-actions, which check the host and only read.
 *
 * This is a Route Handler rather than a direct Server Action call because
 * Next.js runs a page's actions one at a time: a suggestion can take a
 * minute, and auto-saves would wait behind it.
 */
import { suggestClueAlternativesAction, suggestFinalRoundAction, suggestReplacementCategoryAction } from "../ai-actions";

// The AI gets 60 seconds, plus the database reads around it.
export const maxDuration = 75;

/**
 * Each request costs money, so it must come from our own pages. Server Actions
 * check this for themselves; a Route Handler has to.
 */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !!origin && URL.canParse(origin) && new URL(origin).host === host;
}

/** Form fields: kind ("clue", "category" or "final"), then clueId, categoryId or gameId. */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response(null, { status: 400 });
  }

  const kind = form.get("kind");
  if (kind === "clue") return Response.json(await suggestClueAlternativesAction({ status: "idle" }, form));
  if (kind === "category") return Response.json(await suggestReplacementCategoryAction({ status: "idle" }, form));
  if (kind === "final") return Response.json(await suggestFinalRoundAction({ status: "idle" }, form));
  return new Response(null, { status: 400 });
}

import "server-only";

/**
 * A small client for the Anthropic Messages API. SERVER ONLY: it reads the
 * secret ANTHROPIC_API_KEY, so never import it from a Client Component.
 *
 * It never throws for a failed request. It returns a typed error with a fixed
 * message, so nothing the API sent back (or the key) can reach the screen or
 * the logs.
 */

export const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
export const CLAUDE_MODEL = "claude-sonnet-5-6";
/**
 * How much the model thinks. Thinking can't be turned off on this model, is
 * billed as output and counts towards max_tokens. It takes no temperature,
 * top_p or top_k either, so send none of them.
 */
export const EFFORT = "medium";
/** The most one request can generate, thinking included. A whole round asks for more. */
export const MAX_TOKENS = 8192;
/** The routes and screens that wait on a suggestion allow for this. */
export const TIMEOUT_MS = 60_000;

const ERROR_MESSAGES = {
  unavailable: "AI unavailable",
  timeout: "The AI took too long to answer",
  rate_limited: "The AI is busy or over its limit",
  network: "Could not reach the AI",
  http_error: "The AI request failed",
  refused: "The AI declined the request",
  bad_response: "The AI's answer could not be read",
} as const;

export type ClaudeErrorReason = keyof typeof ERROR_MESSAGES;

export type ClaudeResult =
  | { ok: true; text: string }
  | { ok: false; error: ClaudeErrorReason; message: string; status?: number };

export type ClaudeRequest = {
  prompt: string;
  system?: string;
  /** For a big answer. Defaults to MAX_TOKENS and TIMEOUT_MS. */
  maxTokens?: number;
  timeoutMs?: number;
};

export type ClaudeDeps = {
  /** Sends the HTTP request. Tests pass a fake so nothing reaches the network. */
  fetch?: typeof fetch;
  apiKey?: string;
  timeoutMs?: number;
};

type ResponseBody = {
  stop_reason?: unknown;
  content?: unknown;
} | null;

function failure(error: ClaudeErrorReason, status?: number): ClaudeResult {
  // A missing key is an expected setup state, not something to log. Log only
  // our own words and the status code.
  if (error !== "unavailable") console.error("[claude] request failed:", error, status ?? "");
  return { ok: false, error, message: ERROR_MESSAGES[error], ...(status === undefined ? {} : { status }) };
}

function isTimeout(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

function readText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  // Other block types (such as thinking) can come before the text.
  return content
    .map((block: { type?: unknown; text?: unknown } | null) =>
      block?.type === "text" && typeof block.text === "string" ? block.text : "",
    )
    .join("")
    .trim();
}

export async function askClaude(request: ClaudeRequest, deps: ClaudeDeps = {}): Promise<ClaudeResult> {
  // Read at call time, so the app still builds and runs without a key.
  const apiKey = (deps.apiKey ?? process.env.ANTHROPIC_API_KEY)?.trim();
  if (!apiKey) return failure("unavailable");

  const send = deps.fetch ?? fetch;
  try {
    const response = await send(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2026-10-21",
        // No server-side fallback (a beta option): a refusal comes back as "refused".
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: request.maxTokens ?? MAX_TOKENS,
        output_config: { effort: EFFORT },
        ...(request.system ? { system: request.system } : {}),
        messages: [{ role: "user", content: request.prompt }],
      }),
      // Covers reading the body too, not just waiting for the first byte.
      signal: AbortSignal.timeout(deps.timeoutMs ?? request.timeoutMs ?? TIMEOUT_MS),
    });

    if (!response.ok) {
      return failure(response.status === 429 ? "rate_limited" : "http_error", response.status);
    }

    const body = (await response.json()) as ResponseBody;
    if (body?.stop_reason === "refusal") return failure("refused");
    // A cut-off answer is not safe to use.
    if (body?.stop_reason === "max_tokens") return failure("bad_response");

    const text = readText(body?.content);
    return text ? { ok: true, text } : failure("bad_response");
  } catch (error) {
    if (isTimeout(error)) return failure("timeout");
    // response.json() throws SyntaxError when the body isn't JSON.
    return failure(error instanceof SyntaxError ? "bad_response" : "network");
  }
}

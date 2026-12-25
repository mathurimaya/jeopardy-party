import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { askClaude, CLAUDE_API_URL, CLAUDE_MODEL, MAX_TOKENS, TIMEOUT_MS } from "@/lib/ai/claude";

const FAKE_KEY = "test-key-not-real";

const reply = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

const textReply = (text: string) => reply({ content: [{ type: "text", text }], stop_reason: "end_turn" });

function setup(respond: (init: RequestInit) => Promise<Response> | Response = () => textReply("Paris")) {
  const transport = vi.fn(async (_url: unknown, init?: RequestInit) => respond(init!));
  const ask = (overrides = {}) =>
    askClaude({ prompt: "Suggest a clue" }, { fetch: transport as typeof fetch, apiKey: FAKE_KEY, ...overrides });
  return { transport, ask };
}

/** A transport that never answers, and fails the way fetch does when aborted. */
const hang = (init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
  });

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // The key must never be logged, whatever happened.
  // inspect, not JSON.stringify: an Error serializes to {} and would hide the key.
  expect(inspect(logged.mock.calls, { depth: null })).not.toContain(FAKE_KEY);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("askClaude", () => {
  it("parses a successful answer to text, skipping other block types", async () => {
    const { ask } = setup(() =>
      reply({
        content: [
          { type: "thinking", thinking: "" },
          { type: "text", text: "Who is " },
          { type: "text", text: "Ada? " },
        ],
        stop_reason: "end_turn",
      }),
    );
    expect(await ask()).toEqual({ ok: true, text: "Who is Ada?" });
  });

  it("sends the key in a header with a capped max_tokens and a time limit", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const { ask, transport } = setup();
    await ask();

    const [url, init] = transport.mock.calls[0];
    expect(url).toBe(CLAUDE_API_URL);
    expect((init!.headers as Record<string, string>)["x-api-key"]).toBe(FAKE_KEY);
    expect(init!.body).not.toContain(FAKE_KEY);
    const body = JSON.parse(init!.body as string);
    expect(body.max_tokens).toBe(MAX_TOKENS);
    expect(body.messages).toEqual([{ role: "user", content: "Suggest a clue" }]);
    expect(timeout).toHaveBeenCalledWith(TIMEOUT_MS);
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  it("asks the approved model at medium effort, with nothing it rejects", async () => {
    const { ask, transport } = setup();
    await ask();
    const body = JSON.parse(transport.mock.calls[0][1]!.body as string);
    expect(CLAUDE_MODEL).toBe("claude-sonnet-5-6");
    expect(body.model).toBe(CLAUDE_MODEL);
    expect(body.output_config).toEqual({ effort: "medium" });
    // Thinking can't be disabled, sampling settings are a 400 and so is a prefill.
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "output_config"]);
  });

  it("lets a request ask for more tokens and more time", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const { transport } = setup();
    await askClaude(
      { prompt: "A round", maxTokens: 16_000, timeoutMs: 110_000 },
      { fetch: transport as typeof fetch, apiKey: FAKE_KEY },
    );
    expect(JSON.parse(transport.mock.calls[0][1]!.body as string).max_tokens).toBe(16_000);
    expect(timeout).toHaveBeenCalledWith(110_000);
  });

  it("does not retry a failed request", async () => {
    const { ask, transport } = setup(() => reply({}, 529));
    expect(await ask()).toMatchObject({ ok: false, error: "http_error" });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("reads the key from ANTHROPIC_API_KEY", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    const { transport } = setup();
    await askClaude({ prompt: "Hi" }, { fetch: transport as typeof fetch });
    expect((transport.mock.calls[0][1]!.headers as Record<string, string>)["x-api-key"]).toBe(FAKE_KEY);
  });

  it.each([undefined, "", "   "])("returns AI unavailable without calling out when the key is %j", async (key) => {
    vi.stubEnv("ANTHROPIC_API_KEY", key);
    const { transport } = setup();
    const result = await askClaude({ prompt: "Hi" }, { fetch: transport as typeof fetch });
    expect(result).toEqual({ ok: false, error: "unavailable", message: "AI unavailable" });
    expect(transport).not.toHaveBeenCalled();
  });

  it("maps a non-2xx answer to a typed error without passing on what the API said", async () => {
    const { ask } = setup(() => reply({ error: { message: `upstream detail ${FAKE_KEY}` } }, 500));
    const result = await ask();
    expect(result).toEqual({ ok: false, error: "http_error", message: "The AI request failed", status: 500 });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("upstream detail");
  });

  it("maps a 429 to rate_limited", async () => {
    const { ask } = setup(() => reply({}, 429));
    expect(await ask()).toMatchObject({ ok: false, error: "rate_limited", status: 429 });
  });

  it("maps a slow request to timeout", async () => {
    const { ask } = setup(hang);
    expect(await ask({ timeoutMs: 5 })).toMatchObject({ ok: false, error: "timeout" });
  });

  it("maps a failed connection to network without logging the error", async () => {
    const { ask } = setup(() => Promise.reject(new TypeError(`fetch failed ${FAKE_KEY}`)));
    expect(await ask()).toMatchObject({ ok: false, error: "network" });
  });

  it.each([
    ["an empty content array", { content: [], stop_reason: "end_turn" }],
    ["no content", {}],
    ["a null body", null],
    ["a cut-off answer", { content: [{ type: "text", text: "Who is" }], stop_reason: "max_tokens" }],
    ["a body that is not JSON", "<html>oops</html>"],
  ])("maps %s to bad_response", async (_name, body) => {
    const { ask } = setup(() => reply(body));
    expect(await ask()).toMatchObject({ ok: false, error: "bad_response" });
  });

  it("maps a refusal to refused, ignoring any partial text", async () => {
    const { ask } = setup(() => reply({ content: [{ type: "text", text: "No" }], stop_reason: "refusal" }));
    expect(await ask()).toMatchObject({ ok: false, error: "refused" });
  });
});

import { describe, expect, it } from "vitest";
import { CLAUDE_MODEL, createClaudeModel } from "@/server/assistant/claude";
import type { ModelRequest } from "@/server/assistant/model";

const REQUEST: ModelRequest = {
  context: {},
  kind: "chat",
  locale: "en",
  effort: "low",
  schema: { type: "object" },
  system: "System prompt",
  messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
};

const message = (stopReason: string, text: string) => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: CLAUDE_MODEL,
  content: [{ type: "text", text }],
  stop_reason: stopReason,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

/** A stand-in for the Claude API: no key, no network. */
const respond = (status: number, body: unknown) => {
  const sent: {
    body: Record<string, unknown>;
    headers: Headers;
    url: string;
  }[] = [];
  const fetcher = (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    });
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      })
    );
  };
  return {
    sent,
    model: createClaudeModel({
      apiKey: "test-key",
      fetch: fetcher as typeof fetch,
    }),
  };
};

describe("Claude model", () => {
  it("asks for structured output with refusal fallbacks", async () => {
    const { model, sent } = respond(200, message("end_turn", '{"a":1}'));
    expect(await model.generate(REQUEST)).toEqual({ ok: true, json: { a: 1 } });
    const [request] = sent;
    expect(request?.url).toContain("/v1/messages");
    expect(request?.headers.get("anthropic-beta")).toContain(
      "server-side-fallback-2026-07-01"
    );
    expect(request?.body).toMatchObject({
      model: CLAUDE_MODEL,
      fallbacks: "default",
      system: "System prompt",
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: { type: "object" } },
      },
    });
  });

  it("reports a refusal as declined", async () => {
    const { model } = respond(200, message("refusal", ""));
    expect(await model.generate(REQUEST)).toEqual({
      ok: false,
      reason: "declined",
    });
  });

  it("reports cut-off output, bad JSON and API errors as unavailable", async () => {
    for (const { status, body } of [
      { status: 200, body: message("max_tokens", '{"a":') },
      { status: 200, body: message("end_turn", "not json") },
      {
        status: 400,
        body: { type: "error", error: { type: "invalid_request_error" } },
      },
    ]) {
      const { model } = respond(status, body);
      expect(await model.generate(REQUEST)).toEqual({
        ok: false,
        reason: "unavailable",
      });
    }
  });
});

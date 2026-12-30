import Anthropic from "@anthropic-ai/sdk";
import type { AssistantModel, ModelMessage, ModelReply } from "./model";

/** Chosen in D-38. Change it here only. */
export const CLAUDE_MODEL = "claude-opus-5-6";
const MAX_TOKENS = 16_000;
const TIMEOUT_MS = 60_000;
/** On a refusal the API retries on a fallback model it picks (D-38). */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

const toApi = (message: ModelMessage): Anthropic.Beta.BetaMessageParam => ({
  role: message.role,
  content: message.content.map(
    (part): Anthropic.Beta.BetaContentBlockParam =>
      part.type === "text"
        ? { type: "text", text: part.text }
        : {
            type: "image",
            source: {
              type: "base64",
              media_type: part.mediaType,
              data: part.data,
            },
          }
  ),
});

/**
 * Calls Claude with structured outputs. Errors are logged without the prompt,
 * because the prompt holds household data.
 */
export const createClaudeModel = (options: {
  apiKey: string;
  fetch?: typeof fetch;
}): AssistantModel => {
  const client = new Anthropic({
    apiKey: options.apiKey,
    fetch: options.fetch,
    maxRetries: 1,
    timeout: TIMEOUT_MS,
  });
  return {
    generate: async (request): Promise<ModelReply> => {
      try {
        const response = await client.beta.messages.create({
          model: CLAUDE_MODEL,
          max_tokens: MAX_TOKENS,
          betas: [FALLBACK_BETA],
          fallbacks: "default",
          output_config: {
            effort: request.effort,
            format: { type: "json_schema", schema: request.schema },
          },
          system: request.system,
          messages: request.messages.map(toApi),
        });
        if (response.stop_reason === "refusal") {
          return { ok: false, reason: "declined" };
        }
        if (response.stop_reason !== "end_turn") {
          // max_tokens, schema_enforcement_failed and anything new.
          console.warn("assistant: unusable reply", response.stop_reason);
          return { ok: false, reason: "unavailable" };
        }
        const text = response.content
          .flatMap((block) => (block.type === "text" ? [block.text] : []))
          .join("");
        return { ok: true, json: JSON.parse(text) };
      } catch (error) {
        console.error(
          "assistant: request failed",
          error instanceof Anthropic.APIError
            ? error.status
            : (error as Error).name
        );
        return { ok: false, reason: "unavailable" };
      }
    },
  };
};

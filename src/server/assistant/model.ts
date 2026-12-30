/**
 * The one door to the language model. Services depend on this shape, so tests
 * run with a fake and no API key.
 */

export type ModelPart =
  | { text: string; type: "text" }
  | { data: string; mediaType: "image/jpeg"; type: "image" };

export interface ModelMessage {
  content: ModelPart[];
  role: "assistant" | "user";
}

export interface ModelRequest {
  /** "low" for quick lookups, "medium" for answers that need more care. */
  effort: "low" | "medium";
  messages: ModelMessage[];
  /** JSON Schema the reply must follow (structured outputs). */
  schema: Record<string, unknown>;
  system: string;
}

export type ModelReply =
  | { json: unknown; ok: true }
  /** "declined" is a refusal; "unavailable" is everything else that went wrong. */
  | { ok: false; reason: "declined" | "unavailable" };

export interface AssistantModel {
  generate: (request: ModelRequest) => Promise<ModelReply>;
}

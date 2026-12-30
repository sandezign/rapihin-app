import type { Locale } from "@/i18n/config";
import type { AssistantKind } from "@/lib/assistant";
import type { ItemDetail, ItemSummary, Place } from "@/lib/inventory";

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

/**
 * The records a request was built from. Claude reads them from the prompt; the
 * sample model (D-46) reads them here, so it never parses prompt text.
 */
export interface ModelContext {
  item?: ItemDetail;
  items?: ItemSummary[];
  places?: Place[];
  /** What the person typed, without the tags that mark it as data. */
  text?: string;
}

export interface ModelRequest {
  context: ModelContext;
  /** "low" for quick lookups, "medium" for answers that need more care. */
  effort: "low" | "medium";
  kind: AssistantKind;
  locale: Locale;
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

import { env } from "cloudflare:workers";
import type { AssistantMode } from "@/lib/assistant";
import { createClaudeModel } from "./claude";
import { createSampleModel } from "./sample";

/**
 * With a Claude API key the assistant calls Claude. Without one it gives
 * labelled sample answers, so the app can be tried before a key is set (D-46).
 */
export const assistantMode: AssistantMode = env.ANTHROPIC_API_KEY
  ? "claude"
  : "sample";

export const getModel = () =>
  env.ANTHROPIC_API_KEY
    ? createClaudeModel({ apiKey: env.ANTHROPIC_API_KEY })
    : createSampleModel();

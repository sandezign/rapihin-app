import { env } from "cloudflare:workers";
import { createClaudeModel } from "./claude";

/** Whether a Claude API key is set. Without one every feature reports "not set up". */
export const isAssistantConfigured = Boolean(env.ANTHROPIC_API_KEY);

export const getModel = () =>
  env.ANTHROPIC_API_KEY
    ? createClaudeModel({ apiKey: env.ANTHROPIC_API_KEY })
    : null;

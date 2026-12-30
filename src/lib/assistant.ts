import type { DecisionChoice } from "./declutter";
import type { Category, Condition, ItemSummary } from "./inventory";

/**
 * Everything here comes from Claude and is a draft (AGENTS.md, D-40). Nothing is
 * saved until the person confirms it and the server validates it again.
 */

/** "sample" answers are made up for trying the app without a Claude key (D-46). */
export type AssistantMode = "claude" | "sample";

export const ASSISTANT_KINDS = [
  "photo",
  "category",
  "search",
  "chat",
  "advice",
] as const;
export type AssistantKind = (typeof ASSISTANT_KINDS)[number];

/** Requests one member may send in 24 hours, across every assistant feature. */
export const ASSISTANT_DAILY_LIMIT = 200;
export const QUESTION_MAX = 500;
export const CHAT_TURNS_MAX = 20;
/** The longest edge of the photo sent for AI-02. Smaller is faster and cheaper. */
export const ASSISTANT_PHOTO_EDGE = 1024;

/** AI-02 and IV-02. The fields Claude fills in on the Add item form. */
export interface PhotoDraft {
  category: Category;
  condition: Condition;
  confidence: "high" | "low" | "medium";
  name: string;
  notes: string;
  /** Other things Claude noticed, so the person can add them separately. */
  otherItems: string[];
  quantity: number;
}

/** IV-04 */
export interface CategorySuggestion {
  category: Category;
  reason: string;
}

/** FD-02. Claude only reads the question; the search itself is FD-01 and FD-03. */
export interface SearchInterpretation {
  category: Category | null;
  owner: "all" | "mine" | "shared";
  placeId: string | null;
  /** Alternative words to look for, such as a singular and a synonym. */
  terms: string[];
}

export interface SearchAnswer {
  interpretation: SearchInterpretation;
  items: ItemSummary[];
}

/** AI-04. Reflection answers are never sent (D-23). */
export interface DecisionAdvice {
  decision: DecisionChoice;
  questions: string[];
  reasons: string[];
  /** Only for "review later". */
  reviewInDays: number | null;
}

/** AI-05. A step the person can confirm. The server checks it again on save. */
export type AssistantAction =
  | {
      decision: DecisionChoice;
      item: ItemSummary;
      kind: "decide";
      reviewOn: string | null;
    }
  | {
      item: ItemSummary;
      kind: "move";
      placeId: string | null;
      placePath: string[] | null;
    };

export interface ChatTurn {
  role: "assistant" | "user";
  text: string;
}

/** AI-01 and AI-03 */
export interface ChatReply {
  action: AssistantAction | null;
  items: ItemSummary[];
  /** True when the household has more items than Claude was shown. */
  partial: boolean;
  text: string;
}

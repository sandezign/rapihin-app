import type { DecisionChoice } from "@/lib/declutter";
import type { Category, Condition, Decision } from "@/lib/inventory";

/** AI-04. Why the assistant points one way. Each code has a translated sentence. */
export type GuidanceReason =
  | "already_decided"
  | "damaged"
  | "duplicates"
  | "fair_condition"
  | "joy_question"
  | "no_location"
  | "not_seen"
  | "sentimental_last";

export interface Guidance {
  reasons: GuidanceReason[];
  /** A suggestion only. The person decides, and nothing is saved without them. */
  suggestion: DecisionChoice | null;
}

const NOT_SEEN_DAYS = 365;
const DAY_MS = 86_400_000;

export interface GuidanceInput {
  category: Category;
  condition: Condition;
  decision: Decision;
  /** Other visible items with the same name. */
  duplicates: number;
  locationConfirmedAt: number | null;
  locationUpdatedAt: number | null;
  now: number;
  placeId: string | null;
}

/**
 * Simple KonMari-inspired rules, labelled as simulated in the interface. They
 * never suggest a release: giving something away is the person's own call, so
 * the strongest suggestion is to look at it again in the session.
 */
export const guide = (item: GuidanceInput): Guidance => {
  const reasons: GuidanceReason[] = [];
  let suggestion: DecisionChoice | null = null;
  if (item.decision !== "unevaluated") {
    reasons.push("already_decided");
  }
  if (item.category === "sentimental") {
    reasons.push("sentimental_last");
    suggestion = "review_later";
  }
  if (item.condition === "damaged") {
    reasons.push("damaged");
    suggestion ??= "repair";
  } else if (item.condition === "fair") {
    reasons.push("fair_condition");
  }
  if (item.duplicates > 0) {
    reasons.push("duplicates");
  }
  if (item.placeId === null) {
    reasons.push("no_location");
    suggestion ??= "relocate";
  } else {
    const lastSeen = item.locationConfirmedAt ?? item.locationUpdatedAt;
    if (lastSeen !== null && item.now - lastSeen > NOT_SEEN_DAYS * DAY_MS) {
      reasons.push("not_seen");
    }
  }
  reasons.push("joy_question");
  return { reasons, suggestion };
};

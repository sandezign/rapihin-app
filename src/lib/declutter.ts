import type { Category, Decision, ItemSummary } from "./inventory";

/** The KonMari order (DC-01). Uncategorized items come last and are not a step. */
export const KONMARI_CATEGORIES = [
  "clothing",
  "books",
  "papers",
  "komono",
  "sentimental",
] as const satisfies readonly Category[];

/** Every decision a person can take, in the order the screens show them (DC-05). */
export const DECISION_CHOICES = [
  "keep",
  "relocate",
  "repair",
  "review_later",
  "sell",
  "donate",
  "recycle",
  "discard",
] as const satisfies readonly Decision[];
export type DecisionChoice = (typeof DECISION_CHOICES)[number];

const RELEASE_DECISIONS: readonly Decision[] = [
  "sell",
  "donate",
  "recycle",
  "discard",
];
/** Decisions that mean the item should leave the home. */
export const isRelease = (decision: Decision) =>
  RELEASE_DECISIONS.includes(decision);

export const SESSION_ITEMS_MAX = 100;

export interface CategoryProgress {
  category: Category;
  /** Items that have physically left. Never counted in `total`. */
  released: number;
  reviewed: number;
  total: number;
}

export type CategoryState = "done" | "empty" | "started" | "waiting";

export const stateOf = (progress: CategoryProgress): CategoryState => {
  if (progress.total === 0) {
    return progress.released ? "done" : "empty";
  }
  if (progress.reviewed === progress.total) {
    return "done";
  }
  return progress.reviewed || progress.released ? "started" : "waiting";
};

/** The first KonMari category that still has something to review (HM-03). */
export const nextCategory = (progress: CategoryProgress[]) =>
  KONMARI_CATEGORIES.flatMap((category) =>
    progress.filter((entry) => entry.category === category)
  ).find((entry) => entry.reviewed < entry.total);

export interface OpenSession {
  category: Category | null;
  decided: number;
  id: string;
  total: number;
}

export interface SessionItem extends ItemSummary {
  /** What was decided in this session, or null while it is still open. */
  sessionDecision: Decision | null;
}

export interface DeclutterSession {
  category: Category | null;
  completed: boolean;
  id: string;
  items: SessionItem[];
}

/** Calendar date (YYYY-MM-DD) in the household's time zone. */
export const todayIn = (timeZone: string, now = Date.now()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone }).format(now);

export const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

export const isDue = (item: ItemSummary, today: string) =>
  item.decision === "review_later" &&
  item.reviewOn !== null &&
  item.reviewOn <= today;

export const needsReview = (item: ItemSummary, today: string) =>
  item.decision === "unevaluated" || isDue(item, today);

/** What an open item is waiting for, in the order Activity shows it (HM-05). */
export const ACTION_KINDS = [
  "release",
  "approval",
  "due",
  "followUp",
  "later",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export const actionOf = (item: ItemSummary, today: string): ActionKind => {
  if (item.lifecycle === "pending_release") {
    return "release";
  }
  if (item.lifecycle === "pending_approval") {
    return "approval";
  }
  if (item.decision === "review_later") {
    return isDue(item, today) ? "due" : "later";
  }
  return "followUp";
};

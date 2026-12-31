import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { approvalRequests, items, memberPreferences } from "@/db/schema";
import { todayIn } from "@/lib/declutter";
import type { Category } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { ACTIVE, NOT_ARCHIVED, visibleTo } from "@/server/items/visibility";

export const REVIEW_INTERVALS = [7, 30, 90] as const;
export type ReviewInterval = (typeof REVIEW_INTERVALS)[number];

export interface Preferences {
  remindApprovals: boolean;
  remindDue: boolean;
  /** RT-03. Null when whole-home check-ups are off. */
  reviewEveryDays: ReviewInterval | null;
  suggestions: boolean;
  version: number;
}

/** The defaults before a member changes anything: everything on, a monthly check-up. */
export const DEFAULT_PREFERENCES: Preferences = {
  remindDue: true,
  remindApprovals: true,
  suggestions: true,
  reviewEveryDays: 30,
  version: 0,
};

const DAY_MS = 86_400_000;
/** AI-07: a location nobody has confirmed for this long is worth checking. */
const STALE_DAYS = 180;
const SUGGESTIONS_MAX = 3;

export type Suggestion =
  | { count: number; kind: "no_location" }
  | { count: number; kind: "stale_location" }
  | { category: Category; count: number; kind: "category_waiting" };

export interface Reminders {
  /** Shared releases this member may approve (FM-06). */
  approvals: number;
  /** DC-07: "review later" items whose date has come. */
  due: number;
  /** RT-03: when the next check-up is due, or null when it is off. */
  review: { due: boolean; lastAt: number | null; nextAt: number } | null;
  suggestions: Suggestion[];
}

const readPreferences = async (
  db: Database,
  member: MemberContext
): Promise<Preferences & { lastReviewAt: number | null }> => {
  const [row] = await db
    .select()
    .from(memberPreferences)
    .where(
      and(
        eq(memberPreferences.memberId, member.memberId),
        eq(memberPreferences.householdId, member.householdId)
      )
    );
  if (!row) {
    return { ...DEFAULT_PREFERENCES, lastReviewAt: null };
  }
  return {
    remindDue: row.remindDue,
    remindApprovals: row.remindApprovals,
    suggestions: row.suggestions,
    reviewEveryDays: row.reviewEveryDays as ReviewInterval | null,
    version: row.version,
    lastReviewAt: row.lastReviewAt?.getTime() ?? null,
  };
};

export const getPreferences = async (
  db: Database,
  member: MemberContext
): Promise<Preferences> => {
  const { lastReviewAt: _last, ...preferences } = await readPreferences(
    db,
    member
  );
  return preferences;
};

/** AI-09. Saves only the person's own settings, and only the version they saw. */
export const savePreferences = async (
  db: Database,
  member: MemberContext,
  input: Omit<Preferences, "version"> & { expectedVersion: number }
): Promise<Result<{ version: number }>> => {
  const now = Date.now();
  const result =
    input.expectedVersion === 0
      ? await db.run(sql`
          insert into ${memberPreferences}
            (member_id, household_id, remind_due, remind_approvals, suggestions,
             review_every_days, version, updated_at)
          values (${member.memberId}, ${member.householdId}, ${input.remindDue},
            ${input.remindApprovals}, ${input.suggestions}, ${input.reviewEveryDays}, 1, ${now})
          on conflict do nothing`)
      : await db.run(sql`
          update ${memberPreferences}
          set remind_due = ${input.remindDue}, remind_approvals = ${input.remindApprovals},
            suggestions = ${input.suggestions}, review_every_days = ${input.reviewEveryDays},
            version = version + 1, updated_at = ${now}
          where member_id = ${member.memberId} and household_id = ${member.householdId}
            and version = ${input.expectedVersion}`);
  return result.meta.changes === 1
    ? ok({ version: input.expectedVersion + 1 })
    : fail("version_conflict");
};

/** RT-03. Marks today's check-up done, so the next one is counted from now. */
export const finishReview = async (
  db: Database,
  member: MemberContext
): Promise<Result<null>> => {
  const now = Date.now();
  const { reviewEveryDays } = await readPreferences(db, member);
  if (reviewEveryDays === null) {
    return fail("not_found");
  }
  await db.run(sql`
    insert into ${memberPreferences}
      (member_id, household_id, remind_due, remind_approvals, suggestions,
       review_every_days, last_review_at, version, updated_at)
    values (${member.memberId}, ${member.householdId}, 1, 1, 1, ${reviewEveryDays}, ${now}, 1, ${now})
    on conflict (member_id) do update
    set last_review_at = ${now}, updated_at = ${now}
    where member_preferences.household_id = ${member.householdId}`);
  return ok(null);
};

const countSuggestions = async (
  db: Database,
  member: MemberContext,
  now: number
): Promise<Suggestion[]> => {
  const staleBefore = now - STALE_DAYS * DAY_MS;
  const [counts] = await db
    .select({
      noLocation: sql<number>`count(*) filter (where items.place_id is null)`,
      stale: sql<number>`count(*) filter (where items.place_id is not null
        and coalesce(items.location_confirmed_at, items.location_updated_at, items.created_at) < ${staleBefore})`,
    })
    .from(items)
    .where(and(visibleTo(member), ACTIVE));
  // The KonMari order: the first category that still has unreviewed items.
  const [waiting] = await db
    .select({
      category: items.category,
      count: sql<number>`count(*)`,
    })
    .from(items)
    .where(
      and(
        visibleTo(member),
        ACTIVE,
        sql`items.decision = 'unevaluated' and items.category <> 'uncategorized'`
      )
    )
    .groupBy(items.category)
    .orderBy(
      sql`case items.category when 'clothing' then 1 when 'books' then 2
        when 'papers' then 3 when 'komono' then 4 else 5 end`
    )
    .limit(1);
  const found: Suggestion[] = [];
  if (counts?.noLocation) {
    found.push({ kind: "no_location", count: counts.noLocation });
  }
  if (counts?.stale) {
    found.push({ kind: "stale_location", count: counts.stale });
  }
  if (waiting) {
    found.push({
      kind: "category_waiting",
      category: waiting.category,
      count: waiting.count,
    });
  }
  return found.slice(0, SUGGESTIONS_MAX);
};

/** FM-06. Releases this member may approve: never their own requests. */
export const countWaitingApprovals = async (
  db: Database,
  member: MemberContext
): Promise<number> => {
  if (!can(member.role, "release.approve")) {
    return 0;
  }
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(approvalRequests)
    .innerJoin(items, eq(items.id, approvalRequests.itemId))
    .where(
      and(
        eq(approvalRequests.householdId, member.householdId),
        eq(approvalRequests.status, "pending"),
        sql`approval_requests.requester_member_id <> ${member.memberId}`,
        visibleTo(member),
        NOT_ARCHIVED
      )
    );
  return row?.count ?? 0;
};

/**
 * DC-07, RT-03, AI-07, shown in the app only (D-10). Worked out from the
 * records each time, so there is no separate queue to fall out of step.
 */
export const getReminders = async (
  db: Database,
  member: MemberContext
): Promise<Reminders> => {
  const now = Date.now();
  const preferences = await readPreferences(db, member);
  const today = todayIn(member.timezone);
  const [dueRow] = preferences.remindDue
    ? await db
        .select({ count: sql<number>`count(*)` })
        .from(items)
        .where(
          and(
            visibleTo(member),
            ACTIVE,
            sql`items.decision = 'review_later' and items.review_on <= ${today}`
          )
        )
    : [];
  let review: Reminders["review"] = null;
  if (preferences.reviewEveryDays !== null) {
    const nextAt =
      preferences.lastReviewAt === null
        ? now
        : preferences.lastReviewAt + preferences.reviewEveryDays * DAY_MS;
    review = { due: nextAt <= now, lastAt: preferences.lastReviewAt, nextAt };
  }
  return {
    due: dueRow?.count ?? 0,
    approvals: preferences.remindApprovals
      ? await countWaitingApprovals(db, member)
      : 0,
    review,
    suggestions: preferences.suggestions
      ? await countSuggestions(db, member, now)
      : [],
  };
};

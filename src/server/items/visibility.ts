import { sql } from "drizzle-orm";
import type { MemberContext } from "@/server/households/service";

/**
 * The one rule for who can see an item: shared items of the member's own
 * household, and their own personal items. Every item, photo, count and search
 * query uses it. Roles are deliberately absent, so an Admin sees no more.
 *
 * Columns are written out because Drizzle drops table names in some queries.
 */
export const visibleTo = (member: MemberContext) => sql`
  items.household_id = ${member.householdId}
  and (items.owner_type = 'shared' or items.owner_member_id = ${member.memberId})`;

export const NOT_ARCHIVED = sql`items.lifecycle <> 'archived'`;
export const ACTIVE = sql`items.lifecycle = 'active'`;
export const ARCHIVED = sql`items.lifecycle = 'archived'`;

/** Not decided yet, or "review later" and the date has come. */
export const needsReviewOn = (today: string) => sql`(
  items.decision = 'unevaluated'
  or (items.decision = 'review_later' and items.review_on <= ${today})
)`;

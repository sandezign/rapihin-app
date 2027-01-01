import { and, asc, desc, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { items } from "@/db/schema";
import type { CategoryProgress } from "@/lib/declutter";
import { todayIn } from "@/lib/declutter";
import type { Category, ItemSummary } from "@/lib/inventory";
import { CATEGORIES } from "@/lib/inventory";
import type { MemberContext } from "@/server/households/service";
import { summaryColumns, toSummary } from "@/server/items/service";
import {
  ARCHIVED,
  NOT_ARCHIVED,
  needsReviewOn,
  visibleTo,
} from "@/server/items/visibility";
import { listPlaces } from "@/server/spaces/service";

/**
 * DC-01 and HM-03, for the items this member can see. Reviewed and physically
 * released are separate counts, and nothing here comes from sessions.
 */
export const getProgress = async (
  db: Database,
  member: MemberContext
): Promise<CategoryProgress[]> => {
  const waiting = needsReviewOn(todayIn(member.timezone));
  const rows = await db
    .select({
      category: items.category,
      total: sql<number>`count(*) filter (where ${NOT_ARCHIVED})`,
      reviewed: sql<number>`count(*) filter (where ${NOT_ARCHIVED} and not ${waiting})`,
      released: sql<number>`count(*) filter (where ${ARCHIVED})`,
    })
    .from(items)
    .where(visibleTo(member))
    .groupBy(items.category);
  return CATEGORIES.map(
    (category) =>
      rows.find((row) => row.category === category) ?? {
        category,
        total: 0,
        reviewed: 0,
        released: 0,
      }
  );
};

/** One photo per category for Home, taken only from items this member can see. */
export const getCategoryPhotos = async (
  db: Database,
  member: MemberContext
): Promise<Partial<Record<Category, string>>> => {
  const rows = await db
    .select({
      category: items.category,
      photoId: sql<string>`photo.id`,
      // SQLite takes the other columns from the row that holds the maximum.
      newest: sql<number>`max(photo.created_at)`,
    })
    .from(items)
    .innerJoin(sql`item_photos as photo`, sql`photo.item_id = items.id`)
    .where(and(visibleTo(member), NOT_ARCHIVED))
    .groupBy(items.category);
  return Object.fromEntries(rows.map((row) => [row.category, row.photoId]));
};

/**
 * HM-05 and DC-06: everything that waits for someone. This is read from the
 * items themselves, so there is no second list to keep in step.
 */
export const listActions = async (
  db: Database,
  member: MemberContext
): Promise<ItemSummary[]> => {
  const [rows, places] = await Promise.all([
    db
      .select(summaryColumns)
      .from(items)
      .where(
        and(
          visibleTo(member),
          sql`(
            items.lifecycle in ('pending_approval', 'pending_release')
            or (items.lifecycle = 'active' and items.decision in ('relocate', 'repair', 'review_later'))
          )`
        )
      )
      .orderBy(asc(items.reviewOn), desc(items.updatedAt), asc(items.id)),
    listPlaces(db, member),
  ]);
  return rows.map((row) => toSummary(row, places));
};

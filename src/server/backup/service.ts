import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { households, itemEvents, items } from "@/db/schema";
import type { MemberContext } from "@/server/households/service";
import { visibleTo } from "@/server/items/visibility";
import { listPlaces } from "@/server/spaces/service";

export const EXPORT_FORMAT = "rapihin-export";
export const EXPORT_VERSION = 1;

/**
 * A copy of everything this member can see, for them to keep (D-11). It uses
 * the same visibility rule as every screen, so it never holds another
 * member's personal items. Photos stay in the app.
 */
export const exportHousehold = async (db: Database, member: MemberContext) => {
  const [[household], places, rows] = await Promise.all([
    db
      .select({ name: households.name, timezone: households.timezone })
      .from(households)
      .where(eq(households.id, member.householdId)),
    listPlaces(db, member),
    db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        ownerType: items.ownerType,
        quantity: items.quantity,
        condition: items.condition,
        lifecycle: items.lifecycle,
        decision: items.decision,
        reviewOn: items.reviewOn,
        notes: items.notes,
        placeId: items.placeId,
        createdAt: items.createdAt,
        updatedAt: items.updatedAt,
        archivedAt: items.archivedAt,
      })
      .from(items)
      .where(visibleTo(member))
      .orderBy(asc(items.createdAt), asc(items.id)),
  ]);
  const ids = rows.map((row) => row.id);
  const events = ids.length
    ? await db
        .select({
          itemId: itemEvents.itemId,
          type: itemEvents.type,
          metadata: itemEvents.metadata,
          occurredAt: itemEvents.occurredAt,
        })
        .from(itemEvents)
        .where(
          and(
            eq(itemEvents.householdId, member.householdId),
            inArray(itemEvents.itemId, ids)
          )
        )
        .orderBy(asc(itemEvents.occurredAt))
    : [];
  const pathOf = (id: string | null) =>
    places.find((place) => place.id === id)?.path ?? null;
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    household: household ?? null,
    places: places.map(({ id, name, parentId, path, type }) => ({
      id,
      name,
      parentId,
      path,
      type,
    })),
    items: rows.map(({ placeId, ...row }) => ({
      ...row,
      placeId,
      placePath: pathOf(placeId),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      archivedAt: row.archivedAt?.toISOString() ?? null,
      history: events
        .filter((event) => event.itemId === row.id)
        .map((event) => ({
          type: event.type,
          occurredAt: event.occurredAt.toISOString(),
          details: JSON.parse(event.metadata ?? "{}") as unknown,
        })),
    })),
  };
};

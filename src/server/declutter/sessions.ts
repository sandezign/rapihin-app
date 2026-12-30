import { and, asc, eq, ne, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { declutterSessionItems, declutterSessions, items } from "@/db/schema";
import type { DeclutterSession, OpenSession } from "@/lib/declutter";
import type { Category } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { summaryColumns, toSummary } from "@/server/items/service";
import { ACTIVE, visibleTo } from "@/server/items/visibility";
import { listPlaces } from "@/server/spaces/service";

/** Sessions are private to the member who started them. */
const ownedBy = (member: MemberContext) =>
  and(
    eq(declutterSessions.householdId, member.householdId),
    eq(declutterSessions.memberId, member.memberId)
  );

/**
 * What a session still contains: items already decided in it, and items that can
 * be decided now. Items that someone else has since released drop out.
 */
const STILL_RELEVANT = sql`(declutter_session_items.decision is not null or ${ACTIVE})`;

/** DC-02. Only one session can be open per member; it can be paused at any time. */
export const startSession = async (
  db: Database,
  member: MemberContext,
  input: { category: Category | null; itemIds: string[]; requestId: string }
): Promise<Result<{ id: string }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const chosen = sql`
    from json_each(${JSON.stringify(input.itemIds)}) as chosen
    join items on items.id = chosen.value
    where ${ACTIVE} and ${visibleTo(member)}`;
  const [created] = await runAtomically(db, [
    sql`
      insert into ${declutterSessions}
        (id, household_id, member_id, category, status, creation_request_id, started_at, updated_at)
      select ${id}, ${member.householdId}, ${member.memberId}, ${input.category}, 'in_progress',
        ${input.requestId}, ${now}, ${now}
      where exists (select 1 ${chosen})
      on conflict do nothing`,
    sql`
      insert into ${declutterSessionItems} (session_id, item_id, household_id, position)
      select ${id}, items.id, items.household_id, chosen.key ${chosen}
        and exists (select 1 from declutter_sessions where id = ${id})
      on conflict do nothing`,
  ]);
  if (created === 1) {
    return ok({ id });
  }
  const [existing] = await db
    .select({
      id: declutterSessions.id,
      requestId: declutterSessions.creationRequestId,
    })
    .from(declutterSessions)
    .where(and(ownedBy(member), ne(declutterSessions.status, "completed")));
  if (existing?.requestId === input.requestId) {
    return ok({ id: existing.id });
  }
  return fail(existing ? "session_open" : "not_found");
};

export const getSession = async (
  db: Database,
  member: MemberContext,
  id: string
): Promise<Result<DeclutterSession>> => {
  const [session] = await db
    .select({
      id: declutterSessions.id,
      category: declutterSessions.category,
      status: declutterSessions.status,
    })
    .from(declutterSessions)
    .where(and(ownedBy(member), eq(declutterSessions.id, id)));
  if (!session) {
    return fail("not_found");
  }
  const [rows, places] = await Promise.all([
    db
      .select({
        ...summaryColumns,
        sessionDecision: declutterSessionItems.decision,
      })
      .from(declutterSessionItems)
      .innerJoin(items, eq(items.id, declutterSessionItems.itemId))
      .where(
        and(
          eq(declutterSessionItems.sessionId, id),
          visibleTo(member),
          STILL_RELEVANT
        )
      )
      .orderBy(asc(declutterSessionItems.position), asc(items.createdAt)),
    listPlaces(db, member),
  ]);
  return ok({
    id: session.id,
    category: session.category,
    completed: session.status === "completed",
    items: rows.map(({ sessionDecision, ...row }) => ({
      ...toSummary(row, places),
      sessionDecision,
    })),
  });
};

/**
 * Joined from the session outwards, so a session whose items have all dropped
 * out is still found and can be finished.
 */
export const findOpenSession = async (
  db: Database,
  member: MemberContext
): Promise<OpenSession | null> => {
  const [row] = await db
    .select({
      id: declutterSessions.id,
      category: declutterSessions.category,
      decided: sql<number>`count(items.id) filter (where declutter_session_items.decision is not null)`,
      total: sql<number>`count(items.id)`,
    })
    .from(declutterSessions)
    .leftJoin(
      declutterSessionItems,
      eq(declutterSessionItems.sessionId, declutterSessions.id)
    )
    .leftJoin(
      items,
      and(
        eq(items.id, declutterSessionItems.itemId),
        visibleTo(member),
        STILL_RELEVANT
      )
    )
    .where(and(ownedBy(member), ne(declutterSessions.status, "completed")))
    .groupBy(declutterSessions.id);
  return row ?? null;
};

/** Finishing never marks skipped items as reviewed: progress is read from the items. */
export const updateSession = async (
  db: Database,
  member: MemberContext,
  input: { id: string; status: "completed" | "in_progress" | "paused" }
): Promise<Result<null>> => {
  const now = Date.now();
  const [updated] = await runAtomically(db, [
    sql`
      update ${declutterSessions}
      set status = ${input.status}, updated_at = ${now},
        completed_at = ${input.status === "completed" ? now : null}
      where id = ${input.id} and household_id = ${member.householdId}
        and member_id = ${member.memberId} and status <> 'completed'`,
  ]);
  if (updated === 1) {
    return ok(null);
  }
  // Finishing twice is harmless.
  const session = await getSession(db, member, input.id);
  return session.ok && input.status === "completed"
    ? ok(null)
    : fail("not_found");
};

/** DC-03. Adds an item recorded during the session to the end of it. */
export const addToSession = async (
  db: Database,
  member: MemberContext,
  input: { itemId: string; sessionId: string }
): Promise<Result<null>> => {
  const [added] = await runAtomically(db, [
    sql`
      insert into ${declutterSessionItems} (session_id, item_id, household_id, position)
      select session.id, items.id, items.household_id,
        (select coalesce(max(position), 0) + 1 from declutter_session_items where session_id = session.id)
      from declutter_sessions as session
      join items on items.household_id = session.household_id
      where session.id = ${input.sessionId} and session.member_id = ${member.memberId}
        and session.status <> 'completed' and items.id = ${input.itemId}
        and ${ACTIVE} and ${visibleTo(member)}
      on conflict do nothing`,
  ]);
  return added === 1 ? ok(null) : fail("not_found");
};

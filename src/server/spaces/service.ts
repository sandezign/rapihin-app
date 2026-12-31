import { and, asc, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { itemEvents, items, places } from "@/db/schema";
import type { Place } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import { auditIfChanged } from "@/server/audit";
import type { MemberContext } from "@/server/households/service";
import { NOT_ARCHIVED, visibleTo } from "@/server/items/visibility";

type PlaceRow = Omit<Place, "path">;

const pathOf = (row: PlaceRow, byId: Map<string, PlaceRow>): string[] => {
  const parent = row.parentId ? byId.get(row.parentId) : undefined;
  return parent ? [...pathOf(parent, byId), row.name] : [row.name];
};

/**
 * Every place in the household, parents before children, siblings in the
 * order the family arranged, or else by name.
 * Counts include only items the caller can see.
 */
export const listPlaces = async (
  db: Database,
  member: MemberContext
): Promise<Place[]> => {
  const rows = await db
    .select({
      id: places.id,
      parentId: places.parentId,
      name: places.name,
      type: places.type,
      version: places.version,
      itemCount: sql<number>`(
        select count(*) from items
        where items.place_id = places.id and ${NOT_ARCHIVED} and ${visibleTo(member)}
      )`,
    })
    .from(places)
    .where(eq(places.householdId, member.householdId))
    .orderBy(asc(places.position), asc(places.name));

  const byId = new Map(rows.map((row) => [row.id, row]));
  const childrenOf = (parentId: string | null): Place[] =>
    rows
      .filter((row) => row.parentId === parentId)
      .flatMap((row) => [
        { ...row, path: pathOf(row, byId) },
        ...childrenOf(row.id),
      ]);
  return childrenOf(null);
};

/** The place itself and everything nested in it. */
export const withDescendants = (all: Place[], id: string): string[] => [
  id,
  ...all
    .filter((place) => place.parentId === id)
    .flatMap((child) => withDescendants(all, child.id)),
];

/**
 * Without a parent this creates a room; inside a room, storage; inside storage,
 * a section. Sections cannot hold other places, so a cycle is impossible (BR-14).
 */
export const createPlace = async (
  db: Database,
  member: MemberContext,
  input: { name: string; parentId: string | null; requestId: string }
): Promise<Result<{ id: string }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const columns = sql`(id, household_id, parent_id, type, name, position, creation_request_id, created_at, updated_at)`;
  const insert = input.parentId
    ? sql`
      insert into ${places} ${columns}
      select ${id}, parent.household_id, parent.id,
        case parent.type when 'room' then 'storage' else 'section' end,
        ${input.name},
        (select case coalesce(max(position), 0) when 0 then 0 else max(position) + 1 end
          from places where parent_id = parent.id),
        ${input.requestId}, ${now}, ${now}
      from ${places} as parent
      where parent.id = ${input.parentId}
        and parent.household_id = ${member.householdId}
        and parent.type in ('room', 'storage')
      on conflict do nothing`
    : sql`
      insert into ${places} ${columns}
      values (${id}, ${member.householdId}, null, 'room', ${input.name}, 0, ${input.requestId}, ${now}, ${now})
      on conflict do nothing`;

  const [created] = await runAtomically(db, [
    insert,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "place",
        resourceId: id,
        eventType: "place_created",
      },
      now
    ),
  ]);
  if (created === 1) {
    return ok({ id });
  }
  const [replayed] = await db
    .select({ id: places.id })
    .from(places)
    .where(
      and(
        eq(places.householdId, member.householdId),
        eq(places.creationRequestId, input.requestId)
      )
    );
  return replayed ? ok(replayed) : fail("not_found");
};

export const renamePlace = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; id: string; name: string }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const now = Date.now();
  const [updated] = await runAtomically(db, [
    sql`
      update ${places}
      set name = ${input.name}, version = version + 1, updated_at = ${now}
      where id = ${input.id}
        and household_id = ${member.householdId}
        and version = ${input.expectedVersion}`,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "place",
        resourceId: input.id,
        eventType: "place_renamed",
      },
      now
    ),
  ]);
  return updated === 1 ? ok(null) : fail("version_conflict");
};

/**
 * Saves the order of everything directly inside one place, for the whole family
 * (D-50). The list must match what is there now, so an order made from an older
 * page never hides a place someone else just added.
 */
export const arrangePlaces = async (
  db: Database,
  member: MemberContext,
  input: {
    parentId: string;
    places: { expectedVersion: number; id: string }[];
  }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const now = Date.now();
  const order = JSON.stringify(
    input.places.map((place, index) => ({ ...place, position: index + 1 }))
  );
  const siblings = sql`
    select count(*) from places as sibling
    where sibling.parent_id = ${input.parentId}
      and sibling.household_id = ${member.householdId}`;
  const [updated] = await runAtomically(db, [
    sql`
      update ${places}
      set position = (
          select value ->> 'position' from json_each(${order})
          where value ->> 'id' = places.id
        ),
        version = version + 1, updated_at = ${now}
      where parent_id = ${input.parentId}
        and household_id = ${member.householdId}
        and (${siblings}) = ${input.places.length}
        and (${siblings} and exists (
          select 1 from json_each(${order})
          where value ->> 'id' = sibling.id
            and value ->> 'expectedVersion' = sibling.version
        )) = ${input.places.length}`,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "place",
        resourceId: input.parentId,
        eventType: "places_arranged",
      },
      now,
      sql`changes() > 0`
    ),
  ]);
  return updated === input.places.length ? ok(null) : fail("version_conflict");
};

/**
 * Deletes a place and everything nested in it. Items inside stay in the
 * inventory with no location, and their history records where they were. This
 * covers other members' personal items too, without telling the caller they exist.
 */
export const deletePlace = async (
  db: Database,
  member: MemberContext,
  id: string
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const all = await listPlaces(db, member);
  if (!all.some((place) => place.id === id)) {
    return fail("not_found");
  }
  const now = Date.now();
  const paths = JSON.stringify(
    Object.fromEntries(all.map((place) => [place.id, place.path]))
  );
  // Read inside the transaction, so a place added meanwhile is included.
  const subtree = sql`
    select id from places where household_id = ${member.householdId} and (
      id = ${id} or parent_id = ${id}
      or parent_id in (select id from places where parent_id = ${id})
    )`;
  const [, , , deleted] = await runAtomically(db, [
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "place",
        resourceId: id,
        eventType: "place_deleted",
      },
      now,
      sql`exists (select 1 from places where id = ${id} and household_id = ${member.householdId})`
    ),
    sql`
      insert into ${itemEvents}
        (id, household_id, item_id, actor_member_id, type, metadata, occurred_at)
      select lower(hex(randomblob(16))), household_id, id, ${member.memberId}, 'moved',
        json_object('from', (select json(value) from json_each(${paths}) where key = place_id), 'to', null),
        ${now}
      from ${items} where place_id in (${subtree})`,
    sql`
      update ${items}
      set place_id = null, location_updated_at = ${now}, location_confirmed_at = null,
        version = version + 1, updated_at = ${now}
      where place_id in (${subtree})`,
    sql`delete from ${places} where id in (${subtree})`,
  ]);
  return deleted ? ok(null) : fail("not_found");
};

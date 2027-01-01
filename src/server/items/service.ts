import type { SQL } from "drizzle-orm";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import {
  householdMembers,
  itemEvents,
  itemPhotos,
  items,
  user,
} from "@/db/schema";
import { LOCALES } from "@/i18n/config";
import { translate } from "@/i18n/translate";
import { todayIn } from "@/lib/declutter";
import type {
  Category,
  Decision,
  ItemDetail,
  ItemEvent,
  ItemEventType,
  ItemFields,
  ItemSummary,
  Place,
} from "@/lib/inventory";
import { CATEGORIES, QUANTITY_MAX } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import { auditIfChanged, PREVIOUS_CHANGED } from "@/server/audit";
import type { MemberContext } from "@/server/households/service";
import { listPlaces, withDescendants } from "@/server/spaces/service";
import {
  ACTIVE,
  ARCHIVED,
  NOT_ARCHIVED,
  needsReviewOn,
  visibleTo,
} from "./visibility";

const MAX_SEARCH_TERMS = 8;
const MIN_PARTIAL_MATCH = 4;
const MAX_DUPLICATES = 5;
const WHITESPACE = /\s+/u;

export interface ItemFilters {
  category?: Category;
  limit: number;
  owner: "all" | "mine" | "shared";
  /** A place ID (including everything nested in it), or "none" for no location. */
  placeId?: string;
  query: string;
  /**
   * "owned" (the default) is everything still in the home, including items
   * waiting to leave (BR-16). "reviewable" can be decided on now.
   */
  status?: "archived" | "owned" | "reviewable";
}

const STATUS_CONDITIONS = {
  archived: ARCHIVED,
  owned: NOT_ARCHIVED,
  reviewable: ACTIVE,
};

const normalize = (text: string) =>
  text.normalize("NFKC").toLowerCase().trim().split(WHITESPACE).join(" ");

const inList = (column: SQL, values: string[]) =>
  sql`${column} in (select value from json_each(${JSON.stringify(values)}))`;

const PLACE_ID = sql.raw("items.place_id");
const CATEGORY = sql.raw("items.category");

/** Matches a category by its name in either language. */
const categoriesMatching = (term: string): Category[] =>
  CATEGORIES.filter((category) =>
    LOCALES.some((locale) =>
      translate(locale, `category.${category}`).toLowerCase().startsWith(term)
    )
  );

/** FD-01: every word must appear in the name, the category or the location. */
const matchesTerm = (term: string, places: Place[]) => {
  const placeIds = places
    .filter((place) => normalize(place.path.join(" ")).includes(term))
    .map((place) => place.id);
  return sql`(
    instr(items.search_name, ${term}) > 0
    or ${inList(CATEGORY, categoriesMatching(term))}
    or ${inList(PLACE_ID, placeIds)}
  )`;
};

const placeCondition = (placeId: string | undefined, places: Place[]) => {
  if (!placeId) {
    return;
  }
  return placeId === "none"
    ? sql`items.place_id is null`
    : inList(PLACE_ID, withDescendants(places, placeId));
};

export const summaryColumns = {
  id: items.id,
  name: items.name,
  category: items.category,
  ownerType: items.ownerType,
  quantity: items.quantity,
  decision: items.decision,
  lifecycle: items.lifecycle,
  reviewOn: items.reviewOn,
  version: items.version,
  placeId: items.placeId,
  photoId: sql<string | null>`(
    select photo.id from item_photos as photo
    where photo.item_id = items.id order by photo.created_at, photo.id limit 1
  )`,
};

export const toSummary = (
  row: Omit<ItemSummary, "placePath">,
  places: Place[]
): ItemSummary => ({
  ...row,
  placePath: places.find((place) => place.id === row.placeId)?.path ?? null,
});

export const listItems = async (
  db: Database,
  member: MemberContext,
  filters: ItemFilters
): Promise<{ items: ItemSummary[]; total: number }> => {
  const places = await listPlaces(db, member);
  const terms = normalize(filters.query)
    .split(" ")
    .filter(Boolean)
    .slice(0, MAX_SEARCH_TERMS);
  const where = and(
    visibleTo(member),
    STATUS_CONDITIONS[filters.status ?? "owned"],
    filters.category ? eq(items.category, filters.category) : undefined,
    filters.owner === "all"
      ? undefined
      : eq(
          items.ownerType,
          filters.owner === "mine" ? "personal" : filters.owner
        ),
    placeCondition(filters.placeId, places),
    ...terms.map((term) => matchesTerm(term, places))
  );
  const [rows, [count]] = await Promise.all([
    db
      .select(summaryColumns)
      .from(items)
      .where(where)
      .orderBy(
        ...(filters.status === "reviewable"
          ? [sql`${needsReviewOn(todayIn(member.timezone))} desc`]
          : []),
        desc(items.updatedAt),
        asc(items.id)
      )
      .limit(filters.limit),
    db.select({ total: sql<number>`count(*)` }).from(items).where(where),
  ]);
  return {
    items: rows.map((row) => toSummary(row, places)),
    total: count?.total ?? 0,
  };
};

/** HM-01 and HM-02. Counts records the member can see, not physical units. */
export const getOverview = async (db: Database, member: MemberContext) => {
  const [row] = await db
    .select({
      items: sql<number>`count(*) filter (where ${NOT_ARCHIVED})`,
      placed: sql<number>`count(items.place_id) filter (where ${NOT_ARCHIVED})`,
      released: sql<number>`count(*) filter (where ${ARCHIVED})`,
      members: sql<number>`(select count(*) from household_members where household_id = ${member.householdId} and status = 'active')`,
      rooms: sql<number>`(select count(*) from places where household_id = ${member.householdId} and type = 'room')`,
    })
    .from(items)
    .where(visibleTo(member));
  return row ?? { items: 0, members: 0, placed: 0, released: 0, rooms: 0 };
};

/** IV-05. Suggestions only: equal names do not prove it is the same item (BR-04). */
export const findDuplicates = async (
  db: Database,
  member: MemberContext,
  name: string
): Promise<ItemSummary[]> => {
  const search = normalize(name);
  const partial =
    search.length >= MIN_PARTIAL_MATCH
      ? sql`or instr(items.search_name, ${search}) > 0
          or (length(items.search_name) >= ${MIN_PARTIAL_MATCH} and instr(${search}, items.search_name) > 0)`
      : sql``;
  const rows = await db
    .select(summaryColumns)
    .from(items)
    .where(
      and(
        visibleTo(member),
        NOT_ARCHIVED,
        sql`(items.search_name = ${search} ${partial})`
      )
    )
    .orderBy(sql`items.search_name = ${search} desc`, desc(items.updatedAt))
    .limit(MAX_DUPLICATES);
  const places = await listPlaces(db, member);
  return rows.map((row) => toSummary(row, places));
};

export interface EventMetadata {
  /** What a move replaced, so the person who made it can take it back. */
  before?: {
    confirmedAt: number | null;
    decision: Decision;
    placeId: string | null;
    updatedAt: number | null;
  };
  decision?: Decision;
  from?: string[] | null;
  /** The decision this one replaced, so it can be taken back. */
  previous?: { decision: Decision; reviewOn: string | null };
  quantity?: { from: number; to: number };
  to?: string[] | null;
}

/** Records history only if the previous statement in the batch changed the item. */
export const recordEvent = (
  member: MemberContext,
  itemId: string,
  type: ItemEventType,
  now: number,
  metadata: EventMetadata = {},
  eventId: string = crypto.randomUUID()
) => sql`
  insert into ${itemEvents}
    (id, household_id, item_id, actor_member_id, type, metadata, occurred_at)
  select ${eventId}, ${member.householdId}, ${itemId}, ${member.memberId},
    ${type}, ${JSON.stringify(metadata)}, ${now}
  where ${PREVIOUS_CHANGED}`;

/** IV-01. Photo and location are optional. */
export const createItem = async (
  db: Database,
  member: MemberContext,
  input: ItemFields & { placeId: string | null; requestId: string }
): Promise<Result<{ id: string }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const places = await listPlaces(db, member);
  const place = places.find((candidate) => candidate.id === input.placeId);
  if (input.placeId && !place) {
    return fail("not_found");
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const [created] = await runAtomically(db, [
    sql`
      insert into ${items}
        (id, household_id, name, search_name, category, owner_type, owner_member_id, place_id,
         quantity, condition, notes, location_updated_at, created_by_member_id,
         creation_request_id, created_at, updated_at)
      values (${id}, ${member.householdId}, ${input.name}, ${normalize(input.name)},
        ${input.category}, ${input.ownerType},
        ${input.ownerType === "personal" ? member.memberId : null}, ${input.placeId},
        ${input.quantity}, ${input.condition}, ${input.notes},
        ${place ? now : null}, ${member.memberId}, ${input.requestId}, ${now}, ${now})
      on conflict do nothing`,
    recordEvent(member, id, "created", now, { to: place?.path ?? null }),
  ]);
  if (created === 1) {
    return ok({ id });
  }
  const [replayed] = await db
    .select({ id: items.id })
    .from(items)
    .where(
      and(
        eq(items.createdByMemberId, member.memberId),
        eq(items.creationRequestId, input.requestId)
      )
    );
  return replayed ? ok(replayed) : fail("not_found");
};

/** The latest entry in an item's history, for taking back the change it records. */
export const lastEvent = async (db: Database, itemId: string) => {
  const [event] = await db
    .select()
    .from(itemEvents)
    .where(eq(itemEvents.itemId, itemId))
    .orderBy(desc(itemEvents.occurredAt), sql`item_events.rowid desc`)
    .limit(1);
  return event
    ? {
        ...event,
        metadata: JSON.parse(event.metadata ?? "{}") as EventMetadata,
      }
    : undefined;
};

export const findVisible = async (
  db: Database,
  member: MemberContext,
  id: string
) => {
  const [row] = await db
    .select()
    .from(items)
    .where(and(visibleTo(member), eq(items.id, id)));
  return row;
};

const toEvent = (row: {
  actorName: string;
  id: string;
  metadata: string | null;
  occurredAt: Date;
  type: ItemEventType;
}): ItemEvent => {
  const metadata = JSON.parse(row.metadata ?? "{}") as EventMetadata;
  return {
    id: row.id,
    type: row.type,
    actorName: row.actorName,
    occurredAt: row.occurredAt.getTime(),
    decision: metadata.decision ?? null,
    from: metadata.from ?? null,
    to: metadata.to ?? null,
    quantity: metadata.quantity ?? null,
  };
};

export const getItem = async (
  db: Database,
  member: MemberContext,
  id: string
): Promise<Result<ItemDetail>> => {
  const row = await findVisible(db, member, id);
  if (!row) {
    return fail("not_found");
  }
  const [places, photos, events] = await Promise.all([
    listPlaces(db, member),
    db
      .select({ id: itemPhotos.id })
      .from(itemPhotos)
      .where(eq(itemPhotos.itemId, id))
      .orderBy(asc(itemPhotos.createdAt), asc(itemPhotos.id)),
    db
      .select({
        id: itemEvents.id,
        type: itemEvents.type,
        metadata: itemEvents.metadata,
        occurredAt: itemEvents.occurredAt,
        actorName: user.name,
      })
      .from(itemEvents)
      .innerJoin(
        householdMembers,
        eq(householdMembers.id, itemEvents.actorMemberId)
      )
      .innerJoin(user, eq(user.id, householdMembers.userId))
      .where(eq(itemEvents.itemId, id))
      .orderBy(desc(itemEvents.occurredAt), sql`item_events.rowid desc`),
  ]);
  return ok({
    id: row.id,
    name: row.name,
    category: row.category,
    condition: row.condition,
    ownerType: row.ownerType,
    quantity: row.quantity,
    notes: row.notes,
    version: row.version,
    decision: row.decision,
    lifecycle: row.lifecycle,
    reviewOn: row.reviewOn,
    archivedAt: row.archivedAt?.getTime() ?? null,
    placeId: row.placeId,
    placePath: places.find((place) => place.id === row.placeId)?.path ?? null,
    photoId: photos[0]?.id ?? null,
    photoIds: photos.map((photo) => photo.id),
    createdAt: row.createdAt.getTime(),
    locationUpdatedAt: row.locationUpdatedAt?.getTime() ?? null,
    locationConfirmedAt: row.locationConfirmedAt?.getTime() ?? null,
    canMakePersonal: row.createdByMemberId === member.memberId,
    events: events.map(toEvent),
  });
};

export interface ItemChange {
  /** Extra statements. Each must include `applied`, which is true only if the item changed. */
  also?: (applied: SQL) => SQL[];
  /** Also written to the household audit log, for release and restore (BR-17). */
  audited?: boolean;
  event: ItemEventType;
  /** The state the item must still be in. Any item in the home by default. */
  from?: SQL;
  metadata?: EventMetadata;
  now: number;
  set: SQL;
}

/** Applies one change and its history entry, only to the version the person saw. */
export const changeItem = async (
  db: Database,
  member: MemberContext,
  target: { expectedVersion: number; id: string },
  change: ItemChange
): Promise<Result<null>> => {
  const eventId = crypto.randomUUID();
  const applied = sql`exists (select 1 from item_events where item_events.id = ${eventId})`;
  const [updated] = await runAtomically(db, [
    sql`
      update ${items}
      set ${change.set}, version = version + 1, updated_at = ${change.now}
      where items.id = ${target.id} and items.version = ${target.expectedVersion}
        and ${change.from ?? NOT_ARCHIVED} and ${visibleTo(member)}`,
    recordEvent(
      member,
      target.id,
      change.event,
      change.now,
      change.metadata,
      eventId
    ),
    ...(change.audited
      ? [
          auditIfChanged(
            {
              householdId: member.householdId,
              actorMemberId: member.memberId,
              resourceType: "item",
              resourceId: target.id,
              eventType: `item_${change.event}`,
            },
            change.now,
            applied
          ),
        ]
      : []),
    ...(change.also?.(applied) ?? []),
  ]);
  return updated === 1 ? ok(null) : fail("version_conflict");
};

/** IV-07, IV-08 and IV-03 edits. */
export const updateItem = async (
  db: Database,
  member: MemberContext,
  input: ItemFields & { expectedVersion: number; id: string }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, input.id);
  if (!current) {
    return fail("not_found");
  }
  const becomesPersonal =
    input.ownerType === "personal" && current.ownerType === "shared";
  // Claiming a shared item would hide it from the family, so only the person
  // who recorded it may correct it. Transfers between members are post-MVP.
  if (becomesPersonal && current.createdByMemberId !== member.memberId) {
    return fail("forbidden");
  }
  return changeItem(db, member, input, {
    event: "updated",
    // Consent covers the item as it was. Changing its owner or quantity while it
    // waits to leave would bypass that, so the release is cancelled first.
    from: ACTIVE,
    now: Date.now(),
    metadata:
      input.quantity === current.quantity
        ? {}
        : { quantity: { from: current.quantity, to: input.quantity } },
    set: sql`
      name = ${input.name}, search_name = ${normalize(input.name)},
      category = ${input.category}, condition = ${input.condition},
      quantity = ${input.quantity}, notes = ${input.notes}, owner_type = ${input.ownerType},
      owner_member_id = ${input.ownerType === "personal" ? member.memberId : null}`,
  });
};

/** IV-05. The person says a new item is one already recorded, so its quantity grows. */
export const addQuantity = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; id: string; quantity: number }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, input.id);
  if (!current) {
    return fail("not_found");
  }
  const total = current.quantity + input.quantity;
  if (total > QUANTITY_MAX) {
    return fail("quantity_limit");
  }
  return changeItem(db, member, input, {
    event: "updated",
    // Consent to release covers the quantity as it was (D-24).
    from: ACTIVE,
    now: Date.now(),
    metadata: { quantity: { from: current.quantity, to: total } },
    set: sql`quantity = ${total}`,
  });
};

/** SP-04 and IV-09. A null place means the location is unknown. */
export const moveItem = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; id: string; placeId: string | null }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const [current, places] = await Promise.all([
    findVisible(db, member, input.id),
    listPlaces(db, member),
  ]);
  const pathOf = (id: string | null) =>
    places.find((place) => place.id === id)?.path ?? null;
  if (!current || (input.placeId && !pathOf(input.placeId))) {
    return fail("not_found");
  }
  if (current.placeId === input.placeId) {
    return ok(null);
  }
  const now = Date.now();
  return changeItem(db, member, input, {
    event: "moved",
    now,
    metadata: {
      from: pathOf(current.placeId),
      to: pathOf(input.placeId),
      before: {
        placeId: current.placeId,
        updatedAt: current.locationUpdatedAt?.getTime() ?? null,
        confirmedAt: current.locationConfirmedAt?.getTime() ?? null,
        decision: current.decision,
      },
    },
    // Moving an item completes a "relocate" decision.
    set: sql`
      place_id = ${input.placeId}, location_updated_at = ${now}, location_confirmed_at = null,
      decision = case decision when 'relocate' then 'keep' else decision end`,
  });
};

/**
 * Takes back the member's own move (D-50), as long as nothing happened to the
 * item since. The earlier place, its dates and the decision all return, and the
 * history keeps both steps.
 */
export const undoMove = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; id: string }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, input.id);
  if (!current) {
    return fail("not_found");
  }
  const [last, places] = await Promise.all([
    lastEvent(db, input.id),
    listPlaces(db, member),
  ]);
  const before = last?.metadata.before;
  if (
    !before ||
    last?.type !== "moved" ||
    last.actorMemberId !== member.memberId
  ) {
    return fail("version_conflict");
  }
  const pathOf = (id: string | null) =>
    places.find((place) => place.id === id)?.path ?? null;
  if (before.placeId && !pathOf(before.placeId)) {
    return fail("not_found");
  }
  return changeItem(db, member, input, {
    event: "moved",
    now: Date.now(),
    metadata: { from: pathOf(current.placeId), to: pathOf(before.placeId) },
    set: sql`
      place_id = ${before.placeId}, location_updated_at = ${before.updatedAt},
      location_confirmed_at = ${before.confirmedAt}, decision = ${before.decision}`,
  });
};

/** FD-04. Someone physically found the item at its recorded location (BR-19). */
export const confirmLocation = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; id: string }
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const item = await getItem(db, member, input.id);
  if (!item.ok) {
    return item;
  }
  if (!item.data.placePath) {
    return fail("not_found");
  }
  const now = Date.now();
  return changeItem(db, member, input, {
    event: "location_confirmed",
    now,
    metadata: { to: item.data.placePath },
    set: sql`location_confirmed_at = ${now}`,
  });
};

import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { items } from "@/db/schema";
import { suggestCategory } from "@/lib/assistant/category";
import { guide } from "@/lib/assistant/guidance";
import type { Intent, SearchPlan } from "@/lib/assistant/intent";
import { readIntent } from "@/lib/assistant/intent";
import type { AssistantReply } from "@/lib/assistant/reply";
import { normalize } from "@/lib/assistant/text";
import { todayIn } from "@/lib/declutter";
import type { ItemSummary, Place } from "@/lib/inventory";
import { ITEM_NAME_MAX } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import {
  findVisible,
  listItems,
  summaryColumns,
  toSummary,
} from "@/server/items/service";
import {
  ACTIVE,
  NOT_ARCHIVED,
  needsReviewOn,
  visibleTo,
} from "@/server/items/visibility";
import { listPlaces } from "@/server/spaces/service";

const SHOWN = 5;

const search = (db: Database, member: MemberContext, plan: SearchPlan) =>
  listItems(db, member, { ...plan, limit: SHOWN });

/** An exact name match wins; otherwise the only match, if there is one. */
const pickOne = (found: ItemSummary[], query: string) => {
  const exact = found.filter((item) => normalize(item.name) === query);
  if (exact.length === 1) {
    return exact[0];
  }
  return found.length === 1 ? found[0] : undefined;
};

const countReview = async (db: Database, member: MemberContext) => {
  const today = todayIn(member.timezone);
  const [row] = await db
    .select({
      noLocation: sql<number>`count(*) filter (where items.place_id is null)`,
      toReview: sql<number>`count(*) filter (where ${ACTIVE} and ${needsReviewOn(today)})`,
      unconfirmed: sql<number>`count(*) filter (where items.place_id is not null and items.location_confirmed_at is null)`,
    })
    .from(items)
    .where(and(visibleTo(member), NOT_ARCHIVED));
  return row ?? { noLocation: 0, toReview: 0, unconfirmed: 0 };
};

const findOrChoose = async (
  db: Database,
  member: MemberContext,
  plan: SearchPlan,
  next: "decide" | "move"
): Promise<{ item: ItemSummary } | { reply: AssistantReply }> => {
  const found = await search(db, member, plan);
  const item = pickOne(found.items, plan.query);
  if (item) {
    return { item };
  }
  if (!found.items.length) {
    return { reply: { kind: "not_found", query: plan.query } };
  }
  return { reply: { kind: "choose", items: found.items, next } };
};

const answerMove = async (
  db: Database,
  member: MemberContext,
  intent: Extract<Intent, { type: "move" }>
): Promise<AssistantReply> => {
  if (!can(member.role, "inventory.edit")) {
    return { kind: "not_allowed" };
  }
  if (!intent.place) {
    return { kind: "no_place", placeText: intent.placeText };
  }
  const to = { id: intent.place.id, path: intent.place.path };
  const result = await findOrChoose(db, member, intent.search, "move");
  if ("reply" in result) {
    return result.reply.kind === "choose"
      ? { ...result.reply, to }
      : result.reply;
  }
  return {
    kind: "move_draft",
    item: result.item,
    to,
  };
};

const answerDecide = async (
  db: Database,
  member: MemberContext,
  plan: SearchPlan
): Promise<AssistantReply> => {
  const result = await findOrChoose(db, member, plan, "decide");
  if ("reply" in result) {
    return result.reply;
  }
  return guideItem(db, member, result.item);
};

const guideItem = async (
  db: Database,
  member: MemberContext,
  item: ItemSummary
): Promise<AssistantReply> => {
  const row = await findVisible(db, member, item.id);
  if (!row) {
    return { kind: "not_found", query: "" };
  }
  const same = await listItems(db, member, {
    query: row.name,
    owner: "all",
    limit: SHOWN,
  });
  const duplicates = same.items.filter(
    (other) =>
      other.id !== row.id && normalize(other.name) === normalize(row.name)
  ).length;
  return {
    kind: "decide",
    item,
    guidance: guide({
      category: row.category,
      condition: row.condition,
      decision: row.decision,
      duplicates,
      placeId: row.placeId,
      locationConfirmedAt: row.locationConfirmedAt?.getTime() ?? null,
      locationUpdatedAt: row.locationUpdatedAt?.getTime() ?? null,
      now: Date.now(),
    }),
  };
};

const answerAdd = (
  member: MemberContext,
  intent: Extract<Intent, { type: "add" }>,
  places: Place[]
): AssistantReply => {
  if (!can(member.role, "inventory.edit")) {
    return { kind: "not_allowed" };
  }
  const name = intent.name.slice(0, ITEM_NAME_MAX);
  const suggested = suggestCategory(name);
  const place = places.find((candidate) => candidate.id === intent.placeId);
  return {
    kind: "add_draft",
    name,
    quantity: intent.quantity,
    category: suggested ?? "uncategorized",
    categorySuggested: suggested !== null,
    placeId: place?.id ?? null,
    placePath: place?.path ?? null,
    placeText: place ? null : (intent.placeText ?? null),
  };
};

/**
 * AI-01 to AI-05, simulated. Reads the message with fixed rules and answers
 * only from records the member may see. It never writes anything.
 */
export const respond = async (
  db: Database,
  member: MemberContext,
  message: string
): Promise<Result<AssistantReply>> => {
  const places = await listPlaces(db, member);
  const intent = readIntent(message, places);
  switch (intent.type) {
    case "help":
      return ok({ kind: "help" });
    case "review":
      return ok({ kind: "review", ...(await countReview(db, member)) });
    case "add":
      return ok(
        intent.name ? answerAdd(member, intent, places) : { kind: "help" }
      );
    case "move":
      return ok(await answerMove(db, member, intent));
    case "decide":
      return ok(await answerDecide(db, member, intent.search));
    case "count": {
      const found = await listItems(db, member, {
        ...intent.search,
        limit: 1,
      });
      return ok({ kind: "count", search: intent.search, total: found.total });
    }
    default: {
      const found = await search(db, member, intent.search);
      return ok(
        found.total
          ? {
              kind: "found",
              items: found.items,
              search: intent.search,
              total: found.total,
            }
          : { kind: "not_found", query: intent.search.query }
      );
    }
  }
};

/** AI-04 for one item the person picked from a list. */
export const adviseOn = async (
  db: Database,
  member: MemberContext,
  itemId: string
): Promise<Result<AssistantReply>> => {
  const row = await findVisible(db, member, itemId);
  if (!row) {
    return fail("not_found");
  }
  const places = await listPlaces(db, member);
  const [summary] = await db
    .select(summaryColumns)
    .from(items)
    .where(and(visibleTo(member), eq(items.id, itemId)));
  if (!summary) {
    return fail("not_found");
  }
  return ok(await guideItem(db, member, toSummary(summary, places)));
};

/** FD-02 for the item list: the same reading, returned as filters. */
export const interpretSearch = async (
  db: Database,
  member: MemberContext,
  text: string
): Promise<Result<SearchPlan>> => {
  const places = await listPlaces(db, member);
  const intent = readIntent(text, places);
  const plan =
    "search" in intent ? intent.search : { owner: "all" as const, query: "" };
  return ok(
    plan.query || plan.category || plan.placeId
      ? plan
      : { owner: "all", query: normalize(text) }
  );
};

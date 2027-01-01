import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { approvalRequests, auditLogs, items } from "@/db/schema";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays, todayIn } from "@/lib/declutter";
import type { Category } from "@/lib/inventory";
import {
  cancelRelease,
  confirmRelease,
  decideItem,
  finishFollowUp,
  restoreItem,
  splitItem,
  undoDecision,
} from "@/server/declutter/decisions";
import { getProgress, listActions } from "@/server/declutter/progress";
import {
  addToSession,
  findOpenSession,
  getSession,
  startSession,
  updateSession,
} from "@/server/declutter/sessions";
import type { MemberContext } from "@/server/households/service";
import {
  getItem,
  getOverview,
  listItems,
  moveItem,
  updateItem,
} from "@/server/items/service";
import {
  addHousehold,
  addItem,
  addMember,
  addPlace,
  db,
  FIELDS,
  itemOf,
  unwrap,
  uuid,
} from "./fixtures";

const OK = { ok: true, data: null };
const NOT_FOUND = { ok: false, code: "not_found" };
const FORBIDDEN = { ok: false, code: "forbidden" };
const CONFLICT = { ok: false, code: "version_conflict" };
const BAD_DATE = { ok: false, code: "review_date_invalid" };
const TODAY = todayIn("Asia/Jakarta");

let admin: MemberContext;
let member: MemberContext;
let limited: MemberContext;
let outsider: MemberContext;

beforeEach(async () => {
  admin = await addHousehold("Rumah A");
  member = await addMember(admin.householdId, "member");
  limited = await addMember(admin.householdId, "limited");
  outsider = await addHousehold("Rumah B");
});

/** The latest version of an item, read directly so hidden items work too. */
const target = async (id: string) => {
  const [row] = await db
    .select({ version: items.version })
    .from(items)
    .where(eq(items.id, id));
  return { id, expectedVersion: row?.version ?? 0 };
};

const decide = async (
  who: MemberContext,
  id: string,
  decision: DecisionChoice,
  reviewOn: string | null = null
) => decideItem(db, who, { ...(await target(id)), decision, reviewOn });

const consentFor = (itemId: string) =>
  db.select().from(approvalRequests).where(eq(approvalRequests.itemId, itemId));

const begin = (
  who: MemberContext,
  itemIds: string[],
  requestId = uuid(),
  category: Category | null = "papers"
) => startSession(db, who, { category, itemIds, requestId });

const progressOf = async (who: MemberContext, category: Category) =>
  (await getProgress(db, who)).find((entry) => entry.category === category);

describe("DC-05 decisions", () => {
  it("keeps the item in the home for keep, relocate and repair", async () => {
    const id = await addItem(admin);
    for (const decision of ["keep", "relocate", "repair"] as const) {
      expect(await decide(admin, id, decision)).toEqual(OK);
      expect(await itemOf(admin, id)).toMatchObject({
        decision,
        lifecycle: "active",
      });
    }
    expect(await consentFor(id)).toEqual([]);
  });

  it("needs a future date to review later, and clears it afterwards", async () => {
    const id = await addItem(admin);
    for (const date of [null, TODAY, addDays(TODAY, 731)]) {
      expect(await decide(admin, id, "review_later", date)).toEqual(BAD_DATE);
    }
    const date = addDays(TODAY, 30);
    expect(await decide(admin, id, "review_later", date)).toEqual(OK);
    expect((await itemOf(admin, id)).reviewOn).toBe(date);
    expect(await decide(admin, id, "keep")).toEqual(OK);
    expect((await itemOf(admin, id)).reviewOn).toBeNull();
  });

  it("finishes a follow-up by marking it done or by moving the item", async () => {
    const id = await addItem(admin);
    expect(await finishFollowUp(db, admin, await target(id))).toEqual(CONFLICT);
    await decide(admin, id, "repair");
    expect(await finishFollowUp(db, admin, await target(id))).toEqual(OK);
    expect((await itemOf(admin, id)).decision).toBe("keep");

    const placeId = await addPlace(admin, "Gudang");
    await decide(admin, id, "relocate");
    await moveItem(db, admin, { ...(await target(id)), placeId });
    expect((await itemOf(admin, id)).decision).toBe("keep");
  });

  it("refuses limited members, outsiders and other members' private items", async () => {
    const shared = await addItem(admin);
    const personal = await addItem(member, { ownerType: "personal" });
    expect(await decide(limited, shared, "keep")).toEqual(FORBIDDEN);
    expect(await decide(outsider, shared, "keep")).toEqual(NOT_FOUND);
    expect(await decide(admin, personal, "discard")).toEqual(NOT_FOUND);
  });

  it("applies a repeated or stale decision only once", async () => {
    const id = await addItem(member);
    const input = {
      ...(await target(id)),
      decision: "donate" as const,
      reviewOn: null,
    };
    expect(await decideItem(db, member, input)).toEqual(OK);
    expect(await decideItem(db, member, input)).toEqual(CONFLICT);
    expect(await decide(member, id, "sell")).toEqual(CONFLICT);
    expect(await consentFor(id)).toHaveLength(1);
  });
});

describe("DC-06 release needs consent and a physical exit", () => {
  it("lets the owner release a personal item without asking anyone", async () => {
    const id = await addItem(member, { ownerType: "personal" });
    await decide(member, id, "sell");
    expect((await itemOf(member, id)).lifecycle).toBe("pending_release");
    expect(await consentFor(id)).toEqual([]);
    expect(await confirmRelease(db, admin, await target(id))).toEqual(
      NOT_FOUND
    );
    expect(await confirmRelease(db, member, await target(id))).toEqual(OK);
  });

  it("makes a shared item wait for another Admin or Co-Admin", async () => {
    const id = await addItem(member);
    await decide(member, id, "donate");
    expect((await itemOf(member, id)).lifecycle).toBe("pending_approval");
    expect(await consentFor(id)).toMatchObject([
      { requesterMemberId: member.memberId, status: "pending" },
    ]);
    for (const who of [member, admin]) {
      expect(await confirmRelease(db, who, await target(id))).toEqual(CONFLICT);
    }
    expect((await itemOf(member, id)).lifecycle).toBe("pending_approval");
  });

  it("records the requester's own approval when nobody else can approve", async () => {
    const id = await addItem(admin);
    await decide(admin, id, "recycle");
    expect((await itemOf(admin, id)).lifecycle).toBe("pending_release");
    expect(await consentFor(id)).toMatchObject([
      { resolvedByMemberId: admin.memberId, status: "approved" },
    ]);
  });

  it("asks again once a second approver joins", async () => {
    await addMember(admin.householdId, "co_admin");
    const id = await addItem(admin);
    await decide(admin, id, "recycle");
    expect((await itemOf(admin, id)).lifecycle).toBe("pending_approval");
  });

  it("never archives from a decision, and counts the item until it leaves", async () => {
    const id = await addItem(admin);
    await decide(admin, id, "discard");
    expect(await getOverview(db, admin)).toMatchObject({
      items: 1,
      released: 0,
    });
    const confirmation = await target(id);
    expect(await confirmRelease(db, admin, confirmation)).toEqual(OK);
    expect(await confirmRelease(db, admin, confirmation)).toEqual(CONFLICT);
    expect(await getOverview(db, admin)).toMatchObject({
      items: 0,
      released: 1,
    });
    const releases = await db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.resourceId, id),
          eq(auditLogs.eventType, "item_released")
        )
      );
    expect(releases).toHaveLength(1);
  });

  it("refuses to archive an item nobody decided to release", async () => {
    const id = await addItem(admin);
    expect(await confirmRelease(db, admin, await target(id))).toEqual(CONFLICT);
    expect(await confirmRelease(db, limited, await target(id))).toEqual(
      FORBIDDEN
    );
  });

  it("blocks owner and quantity changes while an item waits to leave", async () => {
    for (const ownerType of ["shared", "personal"] as const) {
      const id = await addItem(member, { ownerType });
      await decide(member, id, "donate");
      const edited = await updateItem(db, member, {
        ...FIELDS,
        ...(await target(id)),
        ownerType: ownerType === "shared" ? "personal" : "shared",
        quantity: 9,
      });
      expect(edited).toEqual(CONFLICT);
      expect(await itemOf(member, id)).toMatchObject({
        ownerType,
        quantity: 1,
      });
    }
  });

  it("returns a cancelled release to normal and closes the request", async () => {
    const id = await addItem(member);
    await decide(member, id, "donate");
    expect(await cancelRelease(db, limited, await target(id))).toEqual(
      FORBIDDEN
    );
    expect(await cancelRelease(db, member, await target(id))).toEqual(OK);
    const item = await itemOf(member, id);
    expect(item).toMatchObject({
      decision: "unevaluated",
      lifecycle: "active",
    });
    expect(item.events.map((event) => event.type)).toEqual([
      "release_cancelled",
      "decided",
      "created",
    ]);
    expect(await consentFor(id)).toMatchObject([{ status: "cancelled" }]);
    expect(await cancelRelease(db, member, await target(id))).toEqual(CONFLICT);
  });
});

describe("D-50 taking back a decision", () => {
  const undo = async (who: MemberContext, id: string) =>
    undoDecision(db, who, await target(id));

  it("returns the earlier decision and its review date, once", async () => {
    const id = await addItem(admin);
    const date = addDays(TODAY, 30);
    await decide(admin, id, "review_later", date);
    await decide(admin, id, "review_later", addDays(date, 7));
    expect(await undo(admin, id)).toEqual(OK);
    const item = await itemOf(admin, id);
    expect(item).toMatchObject({ decision: "review_later", reviewOn: date });
    expect(item.events[0]?.type).toBe("decision_undone");
    expect(await undo(admin, id)).toEqual(CONFLICT);

    await decide(admin, id, "repair");
    await finishFollowUp(db, admin, await target(id));
    expect(await undo(admin, id)).toEqual(OK);
    expect((await itemOf(admin, id)).decision).toBe("repair");
  });

  it("ends the release it started, with its request for approval", async () => {
    const waiting = await addItem(member);
    await decide(member, waiting, "donate");
    expect(await undo(member, waiting)).toEqual(OK);
    expect(await itemOf(member, waiting)).toMatchObject({
      decision: "unevaluated",
      lifecycle: "active",
    });
    expect((await consentFor(waiting)).map(({ status }) => status)).toEqual([
      "cancelled",
    ]);

    const own = await addItem(admin);
    await decide(admin, own, "sell");
    expect(await undo(admin, own)).toEqual(OK);
    expect((await consentFor(own)).map(({ status }) => status)).toEqual([
      "cancelled",
    ]);
  });

  it("is refused for everyone else, and after anything else happened", async () => {
    const id = await addItem(admin);
    await decide(admin, id, "sell");
    expect(await undo(limited, id)).toEqual(FORBIDDEN);
    expect(await undo(outsider, id)).toEqual(NOT_FOUND);
    expect(await undo(member, id)).toEqual(CONFLICT);
    await confirmRelease(db, admin, await target(id));
    expect(await undo(admin, id)).toEqual(CONFLICT);
    expect((await itemOf(admin, id)).lifecycle).toBe("archived");

    const secret = await addItem(member, { ownerType: "personal" });
    await decide(member, secret, "keep");
    expect(await undo(admin, secret)).toEqual(NOT_FOUND);
  });

  it("opens the item again in the session where it was decided", async () => {
    const id = await addItem(admin);
    const session = unwrap(await begin(admin, [id]));
    const decisionIn = async () =>
      unwrap(await getSession(db, admin, session.id)).items[0]?.sessionDecision;
    await decide(admin, id, "keep");
    expect(await decisionIn()).toBe("keep");
    await undo(admin, id);
    expect(await decisionIn()).toBeNull();
  });
});

describe("IV-10 archive and restore", () => {
  const archive = async (who: MemberContext, id: string) => {
    await decide(who, id, "donate");
    unwrap(await confirmRelease(db, who, await target(id)));
  };
  const archived = async (who: MemberContext) =>
    (
      await listItems(db, who, {
        query: "",
        owner: "all",
        limit: 50,
        status: "archived",
      })
    ).items.map((item) => item.id);

  it("moves the item between the archive and the inventory with its history", async () => {
    const id = await addItem(admin);
    await archive(admin, id);
    expect(await archived(admin)).toEqual([id]);
    expect(await archived(outsider)).toEqual([]);
    expect(await restoreItem(db, limited, await target(id))).toEqual(FORBIDDEN);
    expect(await restoreItem(db, outsider, await target(id))).toEqual(
      NOT_FOUND
    );
    const restoration = await target(id);
    expect(await restoreItem(db, admin, restoration)).toEqual(OK);
    expect(await restoreItem(db, admin, restoration)).toEqual(CONFLICT);
    expect(await archived(admin)).toEqual([]);
    const item = await itemOf(admin, id);
    expect(item).toMatchObject({ archivedAt: null, lifecycle: "active" });
    expect(item.events.map((event) => event.type)).toEqual([
      "restored",
      "released",
      "decided",
      "created",
    ]);
  });

  it("hides an archived personal item from the Admin", async () => {
    const id = await addItem(member, { ownerType: "personal" });
    await archive(member, id);
    expect(await archived(admin)).toEqual([]);
    expect(await getItem(db, admin, id)).toEqual(NOT_FOUND);
    expect((await getOverview(db, admin)).released).toBe(0);
    expect((await progressOf(admin, "papers"))?.released).toBe(0);
  });
});

describe("BR-11 releasing part of a group", () => {
  const split = async (
    who: MemberContext,
    id: string,
    quantity: number,
    requestId = uuid()
  ) => splitItem(db, who, { ...(await target(id)), quantity, requestId });

  it("splits the group once, without losing or creating units", async () => {
    const id = await addItem(admin, { quantity: 4 });
    const input = { ...(await target(id)), quantity: 3, requestId: uuid() };
    const part = unwrap(await splitItem(db, admin, input));
    expect(unwrap(await splitItem(db, admin, input))).toEqual(part);
    expect((await itemOf(admin, id)).quantity).toBe(1);
    expect((await itemOf(admin, part.id)).quantity).toBe(3);
    expect((await getOverview(db, admin)).items).toBe(2);
  });

  it("refuses to split off everything, or an item waiting to leave", async () => {
    const id = await addItem(admin, { quantity: 2 });
    expect(await split(admin, id, 2)).toEqual(CONFLICT);
    expect(await split(limited, id, 1)).toEqual(FORBIDDEN);
    expect(await split(outsider, id, 1)).toEqual(NOT_FOUND);
    await decide(admin, id, "donate");
    expect(await split(admin, id, 1)).toEqual(CONFLICT);
    expect((await itemOf(admin, id)).quantity).toBe(2);
  });

  it("does not let the person who splits a shared item claim the new part", async () => {
    const id = await addItem(admin, { quantity: 2 });
    const part = unwrap(await split(member, id, 1));
    expect((await itemOf(member, part.id)).canMakePersonal).toBe(false);
    expect(
      await updateItem(db, member, {
        ...FIELDS,
        ...(await target(part.id)),
        ownerType: "personal",
      })
    ).toEqual(FORBIDDEN);
  });
});

describe("DC-02 sessions", () => {
  it("starts, records decisions, pauses, resumes and finishes", async () => {
    const [first, second] = [await addItem(admin), await addItem(admin)];
    const { id } = unwrap(await begin(admin, [second, first]));
    const order = async () =>
      unwrap(await getSession(db, admin, id)).items.map((item) => item.id);
    expect(await order()).toEqual([second, first]);

    await decide(admin, second, "donate");
    await updateSession(db, admin, { id, status: "paused" });
    expect(await findOpenSession(db, admin)).toEqual({
      id,
      category: "papers",
      decided: 1,
      total: 2,
    });
    expect(
      await updateSession(db, admin, { id, status: "in_progress" })
    ).toEqual(OK);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(
        await updateSession(db, admin, { id, status: "completed" })
      ).toEqual(OK);
    }
    expect(await updateSession(db, admin, { id, status: "paused" })).toEqual(
      NOT_FOUND
    );
    expect(await findOpenSession(db, admin)).toBeNull();

    // Decisions taken later do not rewrite a finished session.
    await decide(admin, first, "keep");
    expect(
      unwrap(await getSession(db, admin, id)).items.map(
        (item) => item.sessionDecision
      )
    ).toEqual(["donate", null]);
  });

  it("allows one open session, and treats a repeated start as the same one", async () => {
    const id = await addItem(admin);
    const requestId = uuid();
    const started = unwrap(await begin(admin, [id], requestId));
    expect(unwrap(await begin(admin, [id], requestId))).toEqual(started);
    expect(await begin(admin, [id])).toEqual({
      ok: false,
      code: "session_open",
    });
    expect((await begin(member, [id])).ok).toBe(true);
  });

  it("contains only items the member can see", async () => {
    const shared = await addItem(member);
    const personal = await addItem(member, { ownerType: "personal" });
    const foreign = await addItem(outsider);
    expect(await begin(admin, [personal, foreign])).toEqual(NOT_FOUND);
    expect(await begin(limited, [shared])).toEqual(FORBIDDEN);
    const { id } = unwrap(await begin(admin, [shared, personal, foreign]));
    expect(unwrap(await getSession(db, admin, id)).items).toHaveLength(1);
    expect(
      await addToSession(db, admin, { sessionId: id, itemId: personal })
    ).toEqual(NOT_FOUND);
  });

  it("can still be finished when someone else released all its items", async () => {
    const itemId = await addItem(member);
    const { id } = unwrap(await begin(member, [itemId]));
    await decide(admin, itemId, "donate");
    expect(await findOpenSession(db, member)).toMatchObject({ id, total: 0 });
    expect(
      await updateSession(db, member, { id, status: "completed" })
    ).toEqual(OK);
    expect(await findOpenSession(db, member)).toBeNull();
  });

  it("is private to the member who started it", async () => {
    const { id } = unwrap(await begin(member, [await addItem(member)]));
    const extra = await addItem(admin);
    for (const who of [admin, outsider]) {
      expect(await getSession(db, who, id)).toEqual(NOT_FOUND);
      expect(await updateSession(db, who, { id, status: "completed" })).toEqual(
        NOT_FOUND
      );
      expect(
        await addToSession(db, who, { sessionId: id, itemId: extra })
      ).toEqual(NOT_FOUND);
    }
  });

  it("includes items added or split during the session", async () => {
    const group = await addItem(admin, { quantity: 5 });
    const { id } = unwrap(await begin(admin, [group]));
    const added = await addItem(admin);
    await addToSession(db, admin, { sessionId: id, itemId: added });
    const part = unwrap(
      await splitItem(db, admin, {
        ...(await target(group)),
        quantity: 2,
        requestId: uuid(),
      })
    );
    expect(
      unwrap(await getSession(db, admin, id)).items.map((item) => item.id)
    ).toEqual([group, part.id, added]);
  });
});

describe("HM-03 and HM-05 progress and pending actions", () => {
  it("counts reviewed and released separately, and ignores skipped items", async () => {
    const [kept, released, skipped] = [
      await addItem(admin),
      await addItem(admin),
      await addItem(admin),
    ];
    const { id } = unwrap(await begin(admin, [kept, released, skipped]));
    await decide(admin, kept, "keep");
    await decide(admin, released, "donate");
    await updateSession(db, admin, { id, status: "completed" });
    expect(await progressOf(admin, "papers")).toMatchObject({
      total: 3,
      reviewed: 2,
      released: 0,
    });
    await confirmRelease(db, admin, await target(released));
    expect(await progressOf(admin, "papers")).toMatchObject({
      total: 2,
      reviewed: 1,
      released: 1,
    });
  });

  it("asks for a review again once the chosen date arrives", async () => {
    const id = await addItem(admin);
    await decide(admin, id, "review_later", addDays(TODAY, 7));
    expect((await progressOf(admin, "papers"))?.reviewed).toBe(1);
    await db.update(items).set({ reviewOn: TODAY }).where(eq(items.id, id));
    expect((await progressOf(admin, "papers"))?.reviewed).toBe(0);
  });

  it("lists what waits for someone, without revealing private items", async () => {
    const waiting = await addItem(member);
    const secret = await addItem(member, { ownerType: "personal" });
    await addItem(member);
    await decide(member, waiting, "repair");
    await decide(member, secret, "discard");
    const idsFor = async (who: MemberContext) =>
      (await listActions(db, who)).map((item) => item.id).sort();
    expect(await idsFor(member)).toEqual([waiting, secret].sort());
    expect(await idsFor(admin)).toEqual([waiting]);
    expect(await idsFor(outsider)).toEqual([]);
  });
});

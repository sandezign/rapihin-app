import { and, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import {
  approvalRequests,
  declutterSessionItems,
  itemEvents,
  items,
} from "@/db/schema";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays, isRelease, todayIn } from "@/lib/declutter";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import type { ItemChange } from "@/server/items/service";
import {
  changeItem,
  findVisible,
  lastEvent,
  recordEvent,
} from "@/server/items/service";
import { ACTIVE, ARCHIVED, visibleTo } from "@/server/items/visibility";

const REVIEW_DAYS_MAX = 730;

interface Target {
  expectedVersion: number;
  id: string;
}

const changeVisible = async (
  db: Database,
  member: MemberContext,
  target: Target,
  change: ItemChange
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, target.id);
  if (!current) {
    return fail("not_found");
  }
  const { decision, reviewOn } = current;
  return changeItem(db, member, target, {
    ...change,
    metadata: { ...change.metadata, previous: { decision, reviewOn } },
  });
};

const reviewDateIsValid = (date: string | null, today: string) =>
  date !== null && date > today && date <= addDays(today, REVIEW_DAYS_MAX);

/**
 * DC-05. Choosing to sell, donate, recycle or discard only starts a release: the
 * item stays in the inventory until someone confirms it has left (BR-07).
 *
 * A personal item needs nobody else, because only its owner can see it. A shared
 * item waits for another Admin or Co-Admin. When there is none, the requester's
 * own approval is recorded (BR-06). That check runs inside the write.
 */
export const decideItem = (
  db: Database,
  member: MemberContext,
  input: Target & { decision: DecisionChoice; reviewOn: string | null }
): Promise<Result<null>> => {
  const { decision } = input;
  const reviewOn = decision === "review_later" ? input.reviewOn : null;
  if (
    decision === "review_later" &&
    !reviewDateIsValid(reviewOn, todayIn(member.timezone))
  ) {
    return Promise.resolve(fail("review_date_invalid"));
  }
  const now = Date.now();
  const releaseState = sql`
    case when items.owner_type = 'shared' and exists (
      select 1 from household_members as approver
      where approver.household_id = ${member.householdId}
        and approver.status = 'active'
        and approver.role in ('admin', 'co_admin')
        and approver.id <> ${member.memberId}
    ) then 'pending_approval' else 'pending_release' end`;
  const requestConsent = (applied: ReturnType<typeof sql>) => sql`
    insert into ${approvalRequests}
      (id, household_id, item_id, decision, requester_member_id, status,
       resolved_by_member_id, requested_at, resolved_at)
    select ${crypto.randomUUID()}, items.household_id, items.id, ${decision}, ${member.memberId},
      case items.lifecycle when 'pending_approval' then 'pending' else 'approved' end,
      case items.lifecycle when 'pending_approval' then null else ${member.memberId} end,
      ${now},
      case items.lifecycle when 'pending_approval' then null else ${now} end
    from ${items}
    where items.id = ${input.id} and items.owner_type = 'shared' and ${applied}`;

  return changeVisible(db, member, input, {
    audited: isRelease(decision),
    event: "decided",
    from: ACTIVE,
    metadata: { decision },
    now,
    set: sql`
      decision = ${decision}, review_on = ${reviewOn},
      lifecycle = ${isRelease(decision) ? releaseState : sql`'active'`}`,
    also: (applied) => [
      sql`
        update ${declutterSessionItems}
        set decision = ${decision}, decided_at = ${now}
        where item_id = ${input.id} and ${applied} and session_id in (
          select id from declutter_sessions
          where member_id = ${member.memberId} and status <> 'completed'
        )`,
      ...(isRelease(decision) ? [requestConsent(applied)] : []),
    ],
  });
};

/**
 * Takes back the member's own decision or finished follow-up (D-50), as long as
 * nothing happened to the item since. A release it started ends with it, and the
 * item is open again in the session where it was decided.
 */
export const undoDecision = async (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, target.id);
  if (!current) {
    return fail("not_found");
  }
  const last = await lastEvent(db, target.id);
  const previous = last?.metadata.previous;
  if (
    !previous ||
    last.actorMemberId !== member.memberId ||
    !(last.type === "decided" || last.type === "follow_up_done")
  ) {
    return fail("version_conflict");
  }
  const now = Date.now();
  const decidedAt = last.occurredAt.getTime();
  return changeItem(db, member, target, {
    audited: current.lifecycle !== "active",
    event: "decision_undone",
    metadata: { decision: previous.decision },
    now,
    set: sql`
      decision = ${previous.decision}, review_on = ${previous.reviewOn},
      lifecycle = 'active'`,
    also: (applied) => [
      sql`
        update ${approvalRequests}
        set status = 'cancelled', resolved_by_member_id = ${member.memberId}, resolved_at = ${now}
        where item_id = ${target.id} and requester_member_id = ${member.memberId}
          and requested_at = ${decidedAt} and status in ('pending', 'approved')
          and ${applied}`,
      sql`
        update ${declutterSessionItems}
        set decision = null, decided_at = null
        where item_id = ${target.id} and decided_at = ${decidedAt} and ${applied}
          and session_id in (
            select id from declutter_sessions where member_id = ${member.memberId}
          )`,
    ],
  });
};

/** Returns an item that has not left yet to normal. It needs a new decision. */
export const cancelRelease = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> => {
  const now = Date.now();
  return changeVisible(db, member, target, {
    audited: true,
    event: "release_cancelled",
    from: sql`items.lifecycle in ('pending_approval', 'pending_release')`,
    now,
    set: sql`lifecycle = 'active', decision = 'unevaluated'`,
    also: (applied) => [
      sql`
        update ${approvalRequests}
        set status = 'cancelled', resolved_by_member_id = ${member.memberId}, resolved_at = ${now}
        where item_id = ${target.id} and status = 'pending' and ${applied}`,
    ],
  });
};

/** A pending request that the member did not make and may decide on, checked inside the write. */
const resolvableBy = (member: MemberContext) => sql`
  items.lifecycle = 'pending_approval'
  and exists (
    select 1 from approval_requests as request
    where request.item_id = items.id and request.status = 'pending'
      and request.requester_member_id <> ${member.memberId}
  )
  and exists (
    select 1 from household_members as approver
    where approver.id = ${member.memberId}
      and approver.household_id = ${member.householdId}
      and approver.status = 'active'
      and approver.role in ('admin', 'co_admin')
  )`;

const resolveRequest = (
  member: MemberContext,
  itemId: string,
  status: "approved" | "rejected",
  now: number,
  applied: ReturnType<typeof sql>
) => sql`
  update ${approvalRequests}
  set status = ${status}, resolved_by_member_id = ${member.memberId}, resolved_at = ${now}
  where item_id = ${itemId} and status = 'pending' and ${applied}`;

/**
 * FM-06. Another Admin or Co-Admin agrees that a shared item may leave. It then
 * waits for someone to confirm it has gone; nothing is archived here (BR-07).
 */
export const approveRelease = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> => {
  if (!can(member.role, "release.approve")) {
    return Promise.resolve(fail("forbidden"));
  }
  const now = Date.now();
  return changeVisible(db, member, target, {
    audited: true,
    event: "release_approved",
    from: resolvableBy(member),
    now,
    set: sql`lifecycle = 'pending_release'`,
    also: (applied) => [
      resolveRequest(member, target.id, "approved", now, applied),
    ],
  });
};

/** FM-06 and REQ-003. A refusal returns the item to normal and keeps its history. */
export const refuseRelease = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> => {
  if (!can(member.role, "release.approve")) {
    return Promise.resolve(fail("forbidden"));
  }
  const now = Date.now();
  return changeVisible(db, member, target, {
    audited: true,
    event: "release_refused",
    from: resolvableBy(member),
    now,
    set: sql`lifecycle = 'active', decision = 'unevaluated'`,
    also: (applied) => [
      resolveRequest(member, target.id, "rejected", now, applied),
    ],
  });
};

/** DC-06. Someone confirms the item has physically left. The only way to archive. */
export const confirmRelease = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> => {
  const now = Date.now();
  return changeVisible(db, member, target, {
    audited: true,
    event: "released",
    from: sql`items.lifecycle = 'pending_release'`,
    now,
    set: sql`lifecycle = 'archived', archived_at = ${now}`,
  });
};

/** IV-10. The old location is kept, but nobody has checked it since. */
export const restoreItem = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> =>
  changeVisible(db, member, target, {
    audited: true,
    event: "restored",
    from: ARCHIVED,
    now: Date.now(),
    set: sql`
      lifecycle = 'active', archived_at = null, decision = 'unevaluated',
      location_confirmed_at = null`,
  });

/** Marks a repair or relocation as done. */
export const finishFollowUp = (
  db: Database,
  member: MemberContext,
  target: Target
): Promise<Result<null>> =>
  changeVisible(db, member, target, {
    event: "follow_up_done",
    from: sql`items.decision in ('relocate', 'repair') and ${ACTIVE}`,
    now: Date.now(),
    set: sql`decision = 'keep'`,
  });

/**
 * Moves part of a group into its own record, so that part can be decided on
 * separately (BR-11). The new record keeps the original recorder: otherwise
 * splitting a shared item would let anyone claim the new part as their own.
 */
export const splitItem = async (
  db: Database,
  member: MemberContext,
  input: Target & { quantity: number; requestId: string }
): Promise<Result<{ id: string }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const current = await findVisible(db, member, input.id);
  if (!current) {
    return fail("not_found");
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const created = sql`exists (select 1 from items as part where part.id = ${id})`;
  const [inserted] = await runAtomically(db, [
    sql`
      insert into ${items}
        (id, household_id, name, search_name, category, owner_type, owner_member_id, place_id,
         quantity, condition, availability, decision, review_on, notes, location_updated_at,
         location_confirmed_at, created_by_member_id, creation_request_id, created_at, updated_at)
      select ${id}, household_id, name, search_name, category, owner_type, owner_member_id,
        place_id, ${input.quantity}, condition, availability, decision, review_on, notes,
        location_updated_at, location_confirmed_at, created_by_member_id, ${input.requestId},
        ${now}, ${now}
      from ${items}
      where items.id = ${input.id} and items.version = ${input.expectedVersion}
        and items.quantity > ${input.quantity} and ${ACTIVE} and ${visibleTo(member)}
      on conflict do nothing`,
    sql`
      update ${items}
      set quantity = quantity - ${input.quantity}, version = version + 1, updated_at = ${now}
      where items.id = ${input.id} and ${created}`,
    recordEvent(member, input.id, "split", now, {
      quantity: {
        from: current.quantity,
        to: current.quantity - input.quantity,
      },
    }),
    sql`
      insert into ${itemEvents}
        (id, household_id, item_id, actor_member_id, type, metadata, occurred_at)
      select ${crypto.randomUUID()}, ${member.householdId}, ${id}, ${member.memberId}, 'split',
        ${JSON.stringify({ quantity: { from: current.quantity, to: input.quantity } })}, ${now}
      where ${created}`,
    sql`
      insert into ${declutterSessionItems} (session_id, item_id, household_id, position)
      select entry.session_id, ${id}, entry.household_id, entry.position
      from declutter_session_items as entry
      join declutter_sessions as session on session.id = entry.session_id
      where entry.item_id = ${input.id} and entry.decision is null
        and session.member_id = ${member.memberId} and session.status <> 'completed'
        and ${created}`,
  ]);
  if (inserted === 1) {
    return ok({ id });
  }
  const [replayed] = await db
    .select({ id: items.id })
    .from(items)
    .where(
      and(visibleTo(member), eq(items.creationRequestId, input.requestId))
    );
  return replayed ? ok(replayed) : fail("version_conflict");
};

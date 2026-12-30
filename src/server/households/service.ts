import { and, asc, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { auditLogs, householdMembers, households, user } from "@/db/schema";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import type { MemberRole } from "@/lib/roles";
import { can } from "@/lib/roles";

/**
 * Proof that a user is an active member of a household. It is only built from
 * the session, never from client input, and every query below is scoped by it.
 */
export interface MemberContext {
  householdId: string;
  memberId: string;
  role: MemberRole;
  userId: string;
}

export interface Workspace {
  id: string;
  memberId: string;
  name: string;
  role: MemberRole;
  version: number;
}

export interface MemberSummary {
  id: string;
  isYou: boolean;
  joinedAt: number;
  name: string;
  role: MemberRole;
}

interface AuditEntry {
  actorMemberId: string;
  eventType: string;
  householdId: string;
  metadata?: Record<string, string>;
  resourceId: string;
  resourceType: string;
}

/**
 * Writes the audit row only if the previous statement in the same batch changed
 * exactly one row. D1 runs a batch as one transaction on one connection.
 */
const auditIfChanged = (entry: AuditEntry, now: number) =>
  sql`
    insert into ${auditLogs}
      (id, household_id, actor_member_id, resource_type, resource_id, event_type, metadata, occurred_at)
    select ${crypto.randomUUID()}, ${entry.householdId}, ${entry.actorMemberId},
      ${entry.resourceType}, ${entry.resourceId}, ${entry.eventType},
      ${entry.metadata ? JSON.stringify(entry.metadata) : null}, ${now}
    where changes() = 1`;

export const findWorkspace = async (
  db: Database,
  userId: string
): Promise<Workspace | null> => {
  const [row] = await db
    .select({
      id: households.id,
      name: households.name,
      version: households.version,
      memberId: householdMembers.id,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(
      and(
        eq(householdMembers.userId, userId),
        eq(householdMembers.status, "active")
      )
    )
    .orderBy(asc(householdMembers.joinedAt))
    .limit(1);
  return row ?? null;
};

/** FM-01. Creates the household, its first Admin and the audit row together. */
export const createHousehold = async (
  db: Database,
  userId: string,
  input: { name: string; requestId: string }
): Promise<Result<Workspace>> => {
  const householdId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const now = Date.now();

  const [created] = await runAtomically(db, [
    sql`
      insert into ${households}
        (id, name, created_by, creation_request_id, created_at, updated_at)
      select ${householdId}, ${input.name}, ${userId}, ${input.requestId}, ${now}, ${now}
      where not exists (
        select 1 from ${householdMembers} where user_id = ${userId} and status = 'active'
      )
      on conflict do nothing`,
    sql`
      insert into ${householdMembers} (id, household_id, user_id, role, status, joined_at)
      select ${memberId}, ${householdId}, ${userId}, 'admin', 'active', ${now}
      where changes() = 1`,
    auditIfChanged(
      {
        householdId,
        actorMemberId: memberId,
        resourceType: "household",
        resourceId: householdId,
        eventType: "household_created",
      },
      now
    ),
  ]);

  if (created === 1) {
    return ok({
      id: householdId,
      name: input.name,
      version: 1,
      memberId,
      role: "admin",
    });
  }

  // Nothing was written: either this exact request was replayed, or the user
  // already belongs to a household.
  const existing = await findWorkspace(db, userId);
  const [replayed] = await db
    .select({ id: households.id })
    .from(households)
    .where(
      and(
        eq(households.createdBy, userId),
        eq(households.creationRequestId, input.requestId)
      )
    );
  return existing && replayed?.id === existing.id
    ? ok(existing)
    : fail("already_in_household");
};

export const renameHousehold = async (
  db: Database,
  member: MemberContext,
  input: { expectedVersion: number; name: string }
): Promise<Result<{ name: string; version: number }>> => {
  if (!can(member.role, "household.update")) {
    return fail("forbidden");
  }
  const now = Date.now();
  const [updated] = await runAtomically(db, [
    sql`
      update ${households}
      set name = ${input.name}, version = version + 1, updated_at = ${now}
      where id = ${member.householdId} and version = ${input.expectedVersion}`,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "household",
        resourceId: member.householdId,
        eventType: "household_renamed",
      },
      now
    ),
  ]);
  return updated === 1
    ? ok({ name: input.name, version: input.expectedVersion + 1 })
    : fail("version_conflict");
};

export const listMembers = async (
  db: Database,
  member: MemberContext
): Promise<MemberSummary[]> => {
  const rows = await db
    .select({
      id: householdMembers.id,
      name: user.name,
      role: householdMembers.role,
      joinedAt: householdMembers.joinedAt,
    })
    .from(householdMembers)
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(
      and(
        eq(householdMembers.householdId, member.householdId),
        eq(householdMembers.status, "active")
      )
    )
    .orderBy(asc(householdMembers.joinedAt));
  return rows.map((row) => ({
    ...row,
    joinedAt: row.joinedAt.getTime(),
    isYou: row.id === member.memberId,
  }));
};

/**
 * FM-03. Only an Admin changes roles, and never their own, so a household
 * always keeps at least one Admin.
 */
export const changeMemberRole = async (
  db: Database,
  actor: MemberContext,
  input: { memberId: string; role: MemberRole }
): Promise<Result<{ role: MemberRole }>> => {
  if (
    !can(actor.role, "members.changeRole") ||
    input.memberId === actor.memberId
  ) {
    return fail("forbidden");
  }
  const now = Date.now();
  const [updated] = await runAtomically(db, [
    // The actor's role is checked again inside the write, in case it changed.
    sql`
      update ${householdMembers} set role = ${input.role}
      where id = ${input.memberId}
        and household_id = ${actor.householdId}
        and status = 'active'
        and exists (
          select 1 from household_members as actor
          where actor.id = ${actor.memberId}
            and actor.household_id = ${actor.householdId}
            and actor.role = 'admin' and actor.status = 'active'
        )`,
    auditIfChanged(
      {
        householdId: actor.householdId,
        actorMemberId: actor.memberId,
        resourceType: "member",
        resourceId: input.memberId,
        eventType: "member_role_changed",
        metadata: { role: input.role },
      },
      now
    ),
  ]);
  return updated === 1 ? ok({ role: input.role }) : fail("not_found");
};

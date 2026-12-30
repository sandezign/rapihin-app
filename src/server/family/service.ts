import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { householdMembers, households, invitations, user } from "@/db/schema";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import type { MemberRole } from "@/lib/roles";
import { can, invitableRoles } from "@/lib/roles";
import { auditIfChanged } from "@/server/audit";
import type { MemberContext, Workspace } from "@/server/households/service";
import { findWorkspace } from "@/server/households/service";

/** D-09: an invitation works once, for 7 days. */
export const INVITATION_DAYS = 7;
const DAY_MS = 86_400_000;
const TOKEN_BYTES = 32;
const PADDING = /[=]+$/u;

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(PADDING, "");

export const hashToken = async (token: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

export interface InvitationSummary {
  createdAt: number;
  expiresAt: number;
  id: string;
  invitedBy: string;
  role: MemberRole;
}

/**
 * FM-02. Returns the token once. Only its hash is stored, so the link cannot
 * be shown again; a lost link is revoked and replaced.
 */
export const createInvitation = async (
  db: Database,
  member: MemberContext,
  input: { role: MemberRole }
): Promise<Result<{ expiresAt: number; id: string; token: string }>> => {
  if (
    !(
      can(member.role, "members.invite") &&
      invitableRoles(member.role).includes(input.role)
    )
  ) {
    return fail("forbidden");
  }
  const token = toBase64Url(
    crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  );
  const id = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + INVITATION_DAYS * DAY_MS;
  const [inserted] = await runAtomically(db, [
    // The inviter's role is checked again inside the write.
    sql`
      insert into ${invitations}
        (id, household_id, token_hash, role, invited_by_member_id, expires_at, created_at)
      select ${id}, ${member.householdId}, ${await hashToken(token)}, ${input.role},
        ${member.memberId}, ${expiresAt}, ${now}
      where exists (
        select 1 from household_members as inviter
        where inviter.id = ${member.memberId}
          and inviter.household_id = ${member.householdId}
          and inviter.status = 'active'
          and inviter.role in ('admin', 'co_admin')
      )`,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "invitation",
        resourceId: id,
        eventType: "invitation_created",
        metadata: { role: input.role },
      },
      now
    ),
  ]);
  return inserted === 1 ? ok({ id, token, expiresAt }) : fail("forbidden");
};

/** Open invitations, for the people who may send them. */
export const listInvitations = async (
  db: Database,
  member: MemberContext
): Promise<Result<InvitationSummary[]>> => {
  if (!can(member.role, "members.invite")) {
    return fail("forbidden");
  }
  const rows = await db
    .select({
      id: invitations.id,
      role: invitations.role,
      createdAt: invitations.createdAt,
      expiresAt: invitations.expiresAt,
      invitedBy: user.name,
    })
    .from(invitations)
    .innerJoin(
      householdMembers,
      eq(householdMembers.id, invitations.invitedByMemberId)
    )
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(
      and(
        eq(invitations.householdId, member.householdId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date())
      )
    )
    .orderBy(asc(invitations.createdAt));
  return ok(
    rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.getTime(),
      expiresAt: row.expiresAt.getTime(),
    }))
  );
};

export const revokeInvitation = async (
  db: Database,
  member: MemberContext,
  id: string
): Promise<Result<null>> => {
  if (!can(member.role, "members.invite")) {
    return fail("forbidden");
  }
  const now = Date.now();
  const [updated] = await runAtomically(db, [
    sql`
      update ${invitations} set revoked_at = ${now}
      where id = ${id} and household_id = ${member.householdId}
        and accepted_at is null and revoked_at is null`,
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "invitation",
        resourceId: id,
        eventType: "invitation_revoked",
      },
      now
    ),
  ]);
  return updated === 1 ? ok(null) : fail("not_found");
};

export interface InvitationPreview {
  householdName: string;
  invitedBy: string;
  role: MemberRole;
}

/** What the person opening a link sees before joining. Invalid links all look the same. */
export const previewInvitation = async (
  db: Database,
  token: string
): Promise<Result<InvitationPreview>> => {
  const [row] = await db
    .select({
      householdName: households.name,
      role: invitations.role,
      invitedBy: user.name,
    })
    .from(invitations)
    .innerJoin(households, eq(households.id, invitations.householdId))
    .innerJoin(
      householdMembers,
      eq(householdMembers.id, invitations.invitedByMemberId)
    )
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(
      and(
        eq(invitations.tokenHash, await hashToken(token)),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date())
      )
    );
  return row ? ok(row) : fail("invitation_invalid");
};

/**
 * Joins the household in one transaction: the invitation is used up and the
 * membership created together, or neither happens. A person belongs to one
 * Family Space during the beta (D-14).
 */
export const acceptInvitation = async (
  db: Database,
  userId: string,
  token: string
): Promise<Result<Workspace>> => {
  if (await findWorkspace(db, userId)) {
    return fail("already_in_household");
  }
  const tokenHash = await hashToken(token);
  const memberId = crypto.randomUUID();
  const now = Date.now();
  const usable = sql`
    invitations.token_hash = ${tokenHash} and invitations.accepted_at is null
    and invitations.revoked_at is null and invitations.expires_at > ${now}`;
  const [used] = await runAtomically(db, [
    sql`
      update ${invitations}
      set accepted_at = ${now}, accepted_by_user_id = ${userId}
      where ${usable} and not exists (
        select 1 from household_members where user_id = ${userId} and status = 'active'
      )`,
    sql`
      insert into ${householdMembers} (id, household_id, user_id, role, status, joined_at)
      select ${memberId}, household_id, ${userId}, role, 'active', ${now}
      from ${invitations}
      where token_hash = ${tokenHash} and accepted_by_user_id = ${userId}
        and accepted_at = ${now} and changes() = 1`,
    sql`
      insert into audit_logs
        (id, household_id, actor_member_id, resource_type, resource_id, event_type, metadata, occurred_at)
      select ${crypto.randomUUID()}, household_id, ${memberId}, 'member', ${memberId},
        'member_joined', json_object('role', role), ${now}
      from ${invitations}
      where token_hash = ${tokenHash} and accepted_by_user_id = ${userId}
        and accepted_at = ${now} and changes() = 1`,
  ]);
  if (used !== 1) {
    return (await findWorkspace(db, userId))
      ? fail("already_in_household")
      : fail("invitation_invalid");
  }
  const workspace = await findWorkspace(db, userId);
  return workspace ? ok(workspace) : fail("invitation_invalid");
};

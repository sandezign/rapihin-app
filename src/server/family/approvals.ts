import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { approvalRequests, householdMembers, items, user } from "@/db/schema";
import type { Decision } from "@/lib/inventory";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { visibleTo } from "@/server/items/visibility";

export interface PendingApproval {
  /** True when this member may approve or refuse it: an Admin or Co-Admin who did not ask. */
  canResolve: boolean;
  decision: Decision;
  itemId: string;
  requestedAt: number;
  requesterName: string;
}

/** FM-06. Requests waiting for consent, on items the member can see. */
export const listApprovals = async (
  db: Database,
  member: MemberContext
): Promise<PendingApproval[]> => {
  const rows = await db
    .select({
      itemId: approvalRequests.itemId,
      decision: approvalRequests.decision,
      requestedAt: approvalRequests.requestedAt,
      requesterId: approvalRequests.requesterMemberId,
      requesterName: user.name,
    })
    .from(approvalRequests)
    .innerJoin(items, eq(items.id, approvalRequests.itemId))
    .innerJoin(
      householdMembers,
      eq(householdMembers.id, approvalRequests.requesterMemberId)
    )
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(
      and(
        eq(approvalRequests.householdId, member.householdId),
        eq(approvalRequests.status, "pending"),
        visibleTo(member),
        sql`items.lifecycle = 'pending_approval'`
      )
    )
    .orderBy(asc(approvalRequests.requestedAt));
  const approver = can(member.role, "release.approve");
  return rows.map(({ requesterId, ...row }) => ({
    ...row,
    requestedAt: row.requestedAt.getTime(),
    canResolve: approver && requesterId !== member.memberId,
  }));
};

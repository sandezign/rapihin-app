import type { SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { auditLogs } from "@/db/schema";

interface AuditEntry {
  actorMemberId: string;
  eventType: string;
  householdId: string;
  metadata?: Record<string, string>;
  resourceId: string;
  resourceType: string;
}

/**
 * True when the previous statement in the same batch changed exactly one row.
 * D1 runs a batch as one transaction on one connection.
 */
export const PREVIOUS_CHANGED = sql`changes() = 1`;

export const auditIfChanged = (
  entry: AuditEntry,
  now: number,
  condition: SQL = PREVIOUS_CHANGED
) =>
  sql`
    insert into ${auditLogs}
      (id, household_id, actor_member_id, resource_type, resource_id, event_type, metadata, occurred_at)
    select ${crypto.randomUUID()}, ${entry.householdId}, ${entry.actorMemberId},
      ${entry.resourceType}, ${entry.resourceId}, ${entry.eventType},
      ${entry.metadata ? JSON.stringify(entry.metadata) : null}, ${now}
    where ${condition}`;

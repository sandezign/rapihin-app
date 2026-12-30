import { sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { assistantRequests } from "@/db/schema";
import type { AssistantKind } from "@/lib/assistant";
import { ASSISTANT_DAILY_LIMIT } from "@/lib/assistant";
import type { MemberContext } from "@/server/households/service";

const DAY_MS = 86_400_000;

/**
 * Counts one request against the member's daily limit (D-40), or refuses it.
 * The count and the insert run together, so parallel requests cannot pass it.
 */
export const reserveRequest = async (
  db: Database,
  member: MemberContext,
  kind: AssistantKind,
  now = Date.now()
): Promise<boolean> => {
  const [, inserted] = await runAtomically(db, [
    sql`
      delete from ${assistantRequests}
      where member_id = ${member.memberId} and requested_at < ${now - 2 * DAY_MS}`,
    sql`
      insert into ${assistantRequests} (id, household_id, member_id, kind, requested_at)
      select ${crypto.randomUUID()}, ${member.householdId}, ${member.memberId}, ${kind}, ${now}
      where (
        select count(*) from assistant_requests
        where member_id = ${member.memberId} and requested_at > ${now - DAY_MS}
      ) < ${ASSISTANT_DAILY_LIMIT}`,
  ]);
  return inserted === 1;
};

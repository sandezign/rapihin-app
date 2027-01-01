import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fail, ok } from "@/lib/result";
import { MEMBER_ROLES } from "@/lib/roles";
import { getDb, getSessionUser, withMember } from "@/server/context";
import { approveRelease, refuseRelease } from "@/server/declutter/decisions";
import { changeMemberRole } from "@/server/households/service";
import {
  countWaitingApprovals,
  finishReview,
  getPreferences,
  getReminders,
  REVIEW_INTERVALS,
  savePreferences,
} from "@/server/reminders/service";
import { listApprovals } from "./approvals";
import {
  acceptInvitation,
  createInvitation,
  listInvitations,
  previewInvitation,
  revokeInvitation,
} from "./service";

const id = z.uuid();
const target = z.object({ id, expectedVersion: z.int().positive() });
/** Tokens are 43 URL-safe characters; anything else is refused before a lookup. */
const token = z.string().regex(/^[\w-]{43}$/u);

export const inviteMember = createServerFn({ method: "POST" })
  .validator(z.object({ role: z.enum(MEMBER_ROLES) }))
  .handler(({ data }) =>
    withMember((member) => createInvitation(getDb(), member, data))
  );

export const fetchInvitations = createServerFn().handler(() =>
  withMember((member) => listInvitations(getDb(), member))
);

export const cancelInvitation = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(({ data }) =>
    withMember((member) => revokeInvitation(getDb(), member, data.id))
  );

export const fetchInvitation = createServerFn()
  .validator(z.object({ token: z.string() }))
  .handler(({ data }) => {
    const parsed = token.safeParse(data.token);
    if (!parsed.success) {
      return Promise.resolve(fail("invitation_invalid"));
    }
    return previewInvitation(getDb(), parsed.data);
  });

export const joinFamily = createServerFn({ method: "POST" })
  .validator(z.object({ token }))
  .handler(async ({ data }) => {
    const user = await getSessionUser();
    return user
      ? acceptInvitation(getDb(), user.id, data.token)
      : fail("forbidden");
  });

export const setMemberRole = createServerFn({ method: "POST" })
  .validator(z.object({ memberId: id, role: z.enum(MEMBER_ROLES) }))
  .handler(({ data }) =>
    withMember((member) => changeMemberRole(getDb(), member, data))
  );

export const fetchApprovals = createServerFn().handler(() =>
  withMember(async (member) => ok(await listApprovals(getDb(), member)))
);

export const approveItemRelease = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => approveRelease(getDb(), member, data))
  );

export const refuseItemRelease = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => refuseRelease(getDb(), member, data))
  );

export const fetchReminders = createServerFn().handler(() =>
  withMember(async (member) => ok(await getReminders(getDb(), member)))
);

/** The badge on Activity. Follows the member's reminder settings. */
export const fetchWaitingApprovals = createServerFn().handler(() =>
  withMember(async (member) => {
    const { remindApprovals } = await getPreferences(getDb(), member);
    return ok(
      remindApprovals ? await countWaitingApprovals(getDb(), member) : 0
    );
  })
);

export const fetchPreferences = createServerFn().handler(() =>
  withMember(async (member) => ok(await getPreferences(getDb(), member)))
);

export const savePreferenceSettings = createServerFn({ method: "POST" })
  .validator(
    z.object({
      remindDue: z.boolean(),
      remindApprovals: z.boolean(),
      suggestions: z.boolean(),
      reviewEveryDays: z
        .union(REVIEW_INTERVALS.map((days) => z.literal(days)))
        .nullable(),
      expectedVersion: z.int().min(0),
    })
  )
  .handler(({ data }) =>
    withMember((member) => savePreferences(getDb(), member, data))
  );

export const completeReview = createServerFn({ method: "POST" }).handler(() =>
  withMember((member) => finishReview(getDb(), member))
);

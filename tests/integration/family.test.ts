import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { approvalRequests, invitations, items } from "@/db/schema";
import {
  approveRelease,
  confirmRelease,
  decideItem,
  refuseRelease,
} from "@/server/declutter/decisions";
import { listApprovals } from "@/server/family/approvals";
import {
  acceptInvitation,
  createInvitation,
  listInvitations,
  previewInvitation,
  revokeInvitation,
} from "@/server/family/service";
import type { MemberContext } from "@/server/households/service";
import { findWorkspace, listMembers } from "@/server/households/service";
import {
  countWaitingApprovals,
  finishReview,
  getPreferences,
  getReminders,
  savePreferences,
} from "@/server/reminders/service";
import {
  addHousehold,
  addItem,
  addMember,
  addUser,
  db,
  itemOf,
  unwrap,
} from "./fixtures";

const FORBIDDEN = { ok: false, code: "forbidden" };
const INVALID = { ok: false, code: "invitation_invalid" };

const target = async (member: MemberContext, id: string) => ({
  id,
  expectedVersion: (await itemOf(member, id)).version,
});

const requestDonation = async (member: MemberContext, id: string) =>
  unwrap(
    await decideItem(db, member, {
      ...(await target(member, id)),
      decision: "donate",
      reviewOn: null,
    })
  );

describe("invitations (FM-02)", () => {
  it("lets a new person join once, with the invited role", async () => {
    const admin = await addHousehold("Keluarga Rina");
    const { token } = unwrap(
      await createInvitation(db, admin, { role: "member" })
    );
    expect(unwrap(await previewInvitation(db, token))).toMatchObject({
      householdName: "Keluarga Rina",
      role: "member",
    });
    const joiner = await addUser("Dimas");
    const workspace = unwrap(await acceptInvitation(db, joiner, token));
    expect(workspace).toMatchObject({
      id: admin.householdId,
      role: "member",
    });
    expect((await listMembers(db, admin)).map((m) => m.name)).toContain(
      "Dimas"
    );
    // Single use: a second person, or the same link again, is refused.
    const late = await addUser("Late");
    expect(await acceptInvitation(db, late, token)).toEqual(INVALID);
    expect(await previewInvitation(db, token)).toEqual(INVALID);
    expect(await findWorkspace(db, late)).toBeNull();
  });

  it("stores only a hash of the token", async () => {
    const admin = await addHousehold("Hash");
    const { id, token } = unwrap(
      await createInvitation(db, admin, { role: "limited" })
    );
    const [row] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.id, id));
    expect(row?.tokenHash).not.toContain(token);
    expect(row?.tokenHash).toHaveLength(64);
  });

  it("refuses expired and revoked links", async () => {
    const admin = await addHousehold("Expiry");
    const expired = unwrap(
      await createInvitation(db, admin, { role: "member" })
    );
    await db
      .update(invitations)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitations.id, expired.id));
    expect(
      await acceptInvitation(db, await addUser("A"), expired.token)
    ).toEqual(INVALID);
    const revoked = unwrap(
      await createInvitation(db, admin, { role: "member" })
    );
    unwrap(await revokeInvitation(db, admin, revoked.id));
    expect(
      await acceptInvitation(db, await addUser("B"), revoked.token)
    ).toEqual(INVALID);
    expect(unwrap(await listInvitations(db, admin))).toEqual([]);
  });

  it("keeps a person in one Family Space (D-14)", async () => {
    const first = await addHousehold("First");
    const second = await addHousehold("Second");
    const { token } = unwrap(
      await createInvitation(db, second, { role: "member" })
    );
    expect(await acceptInvitation(db, first.userId, token)).toEqual({
      ok: false,
      code: "already_in_household",
    });
    // The link was not used up by the refused attempt.
    expect((await previewInvitation(db, token)).ok).toBe(true);
  });

  it("limits who may invite, and to which role", async () => {
    const admin = await addHousehold("Roles");
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const member = await addMember(admin.householdId, "member");
    const limited = await addMember(admin.householdId, "limited");
    expect((await createInvitation(db, admin, { role: "co_admin" })).ok).toBe(
      true
    );
    expect(await createInvitation(db, admin, { role: "admin" })).toEqual(
      FORBIDDEN
    );
    expect((await createInvitation(db, coAdmin, { role: "member" })).ok).toBe(
      true
    );
    expect(await createInvitation(db, coAdmin, { role: "co_admin" })).toEqual(
      FORBIDDEN
    );
    expect(await createInvitation(db, member, { role: "limited" })).toEqual(
      FORBIDDEN
    );
    expect(await createInvitation(db, limited, { role: "limited" })).toEqual(
      FORBIDDEN
    );
    expect(await listInvitations(db, member)).toEqual(FORBIDDEN);
  });

  it("cannot revoke another household's invitation", async () => {
    const ours = await addHousehold("Ours invite");
    const theirs = await addHousehold("Theirs invite");
    const { id, token } = unwrap(
      await createInvitation(db, theirs, { role: "member" })
    );
    expect(await revokeInvitation(db, ours, id)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect((await previewInvitation(db, token)).ok).toBe(true);
  });
});

describe("shared release approval (FM-06)", () => {
  it("needs another Admin or Co-Admin, then waits for the item to leave", async () => {
    const admin = await addHousehold("Approve");
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const id = await addItem(admin, { name: "Kursi lama" });
    await requestDonation(admin, id);
    expect((await itemOf(admin, id)).lifecycle).toBe("pending_approval");

    // The requester cannot approve their own request.
    expect(await approveRelease(db, admin, await target(admin, id))).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(await listApprovals(db, admin)).toMatchObject([
      { itemId: id, canResolve: false, decision: "donate" },
    ]);
    expect(await listApprovals(db, coAdmin)).toMatchObject([
      { itemId: id, canResolve: true },
    ]);

    unwrap(await approveRelease(db, coAdmin, await target(coAdmin, id)));
    const item = await itemOf(admin, id);
    expect(item.lifecycle).toBe("pending_release");
    expect(item.events.map((event) => event.type)).toContain(
      "release_approved"
    );
    const [request] = await db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.itemId, id));
    expect(request).toMatchObject({
      status: "approved",
      resolvedByMemberId: coAdmin.memberId,
    });
    // Approval does not archive: someone still confirms it left.
    unwrap(await confirmRelease(db, admin, await target(admin, id)));
    expect((await itemOf(admin, id)).lifecycle).toBe("archived");
  });

  it("returns a refused item to normal and keeps its history", async () => {
    const admin = await addHousehold("Refuse");
    const member = await addMember(admin.householdId, "member");
    const id = await addItem(member, { name: "Rak buku" });
    await requestDonation(member, id);
    unwrap(await refuseRelease(db, admin, await target(admin, id)));
    const item = await itemOf(admin, id);
    expect(item).toMatchObject({
      lifecycle: "active",
      decision: "unevaluated",
    });
    expect(item.events.map((event) => event.type)).toEqual(
      expect.arrayContaining(["decided", "release_refused"])
    );
  });

  it("refuses Members and Limited members", async () => {
    const admin = await addHousehold("No approve");
    const member = await addMember(admin.householdId, "member");
    const limited = await addMember(admin.householdId, "limited");
    await addMember(admin.householdId, "co_admin");
    const id = await addItem(admin, { name: "Meja" });
    await requestDonation(admin, id);
    expect(await approveRelease(db, member, await target(member, id))).toEqual(
      FORBIDDEN
    );
    expect(await refuseRelease(db, limited, await target(limited, id))).toEqual(
      FORBIDDEN
    );
    expect((await itemOf(admin, id)).lifecycle).toBe("pending_approval");
  });

  it("cannot reach an item in another household", async () => {
    const ours = await addHousehold("Ours approve");
    const theirs = await addHousehold("Theirs approve");
    await addMember(theirs.householdId, "co_admin");
    const id = await addItem(theirs, { name: "Sepeda" });
    await requestDonation(theirs, id);
    expect(await approveRelease(db, ours, { id, expectedVersion: 2 })).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await listApprovals(db, ours)).toEqual([]);
  });

  it("re-checks the approver's role inside the write", async () => {
    const admin = await addHousehold("Demoted");
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const id = await addItem(admin, { name: "Lemari" });
    await requestDonation(admin, id);
    const stale = await target(coAdmin, id);
    await db.run(
      `update household_members set role = 'member' where id = '${coAdmin.memberId}'`
    );
    expect(await approveRelease(db, coAdmin, stale)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect((await itemOf(admin, id)).lifecycle).toBe("pending_approval");
  });
});

describe("reminders (DC-07, RT-03, AI-07, AI-09)", () => {
  it("counts due reviews and approvals the member can act on", async () => {
    const admin = await addHousehold("Remind");
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const id = await addItem(admin, { name: "Kipas" });
    await requestDonation(admin, id);
    const later = await addItem(admin, { name: "Kotak" });
    await db
      .update(items)
      .set({ decision: "review_later", reviewOn: "2000-01-01" })
      .where(eq(items.id, later));
    expect(await getReminders(db, coAdmin)).toMatchObject({
      due: 1,
      approvals: 1,
    });
    // The requester is not asked to approve their own request.
    expect((await getReminders(db, admin)).approvals).toBe(0);
  });

  it("counts approvals only for someone who may give them", async () => {
    const admin = await addHousehold("Keluarga Tari");
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const member = await addMember(admin.householdId, "member");
    const outsider = await addHousehold("Keluarga Lain");
    await requestDonation(admin, await addItem(admin));
    expect(await countWaitingApprovals(db, coAdmin)).toBe(1);
    // Never one's own request.
    expect(await countWaitingApprovals(db, admin)).toBe(0);
    expect(await countWaitingApprovals(db, member)).toBe(0);
    expect(await countWaitingApprovals(db, outsider)).toBe(0);
  });

  it("never counts another member's personal items", async () => {
    const admin = await addHousehold("Private reminders");
    const child = await addMember(admin.householdId, "member");
    const id = await addItem(child, { name: "Surat", ownerType: "personal" });
    await db
      .update(items)
      .set({ decision: "review_later", reviewOn: "2000-01-01" })
      .where(eq(items.id, id));
    expect(await getReminders(db, admin)).toMatchObject({
      due: 0,
      suggestions: [],
    });
    expect((await getReminders(db, child)).due).toBe(1);
  });

  it("suggests where to look next", async () => {
    const admin = await addHousehold("Suggest");
    await addItem(admin, { name: "Payung", category: "komono" });
    expect((await getReminders(db, admin)).suggestions).toEqual([
      { kind: "no_location", count: 1 },
      { kind: "category_waiting", category: "komono", count: 1 },
    ]);
  });

  it("follows the member's own settings", async () => {
    const admin = await addHousehold("Prefs");
    const id = await addItem(admin, { name: "Kardus" });
    await db
      .update(items)
      .set({ decision: "review_later", reviewOn: "2000-01-01" })
      .where(eq(items.id, id));
    const before = await getPreferences(db, admin);
    expect(before).toMatchObject({ reviewEveryDays: 30, version: 0 });
    expect((await getReminders(db, admin)).review?.due).toBe(true);
    unwrap(
      await savePreferences(db, admin, {
        remindDue: false,
        remindApprovals: true,
        suggestions: false,
        reviewEveryDays: null,
        expectedVersion: 0,
      })
    );
    expect(await getReminders(db, admin)).toEqual({
      due: 0,
      approvals: 0,
      review: null,
      suggestions: [],
    });
    // A stale version is refused.
    expect(
      await savePreferences(db, admin, {
        ...before,
        expectedVersion: 0,
      })
    ).toEqual({ ok: false, code: "version_conflict" });
  });

  it("counts the next check-up from the last one done", async () => {
    const admin = await addHousehold("Checkup");
    unwrap(await finishReview(db, admin));
    const { review } = await getReminders(db, admin);
    expect(review?.due).toBe(false);
    expect(review?.nextAt).toBeGreaterThan(Date.now());
    // Another member's settings are untouched.
    const other = await addMember(admin.householdId, "member");
    expect((await getReminders(db, other)).review?.due).toBe(true);
  });
});

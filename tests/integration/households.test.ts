import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { auditLogs, householdMembers, households, user } from "@/db/schema";
import type { MemberRole } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import {
  changeMemberRole,
  createHousehold,
  findWorkspace,
  listMembers,
  renameHousehold,
} from "@/server/households/service";

const db = createDb(env.DB);

const addUser = async (name: string): Promise<string> => {
  const id = crypto.randomUUID();
  const now = new Date();
  await db.insert(user).values({
    id,
    name,
    email: `${id}@example.test`,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  return id;
};

const addHousehold = async (name: string): Promise<MemberContext> => {
  const userId = await addUser(`${name} admin`);
  const result = await createHousehold(db, userId, {
    name,
    requestId: crypto.randomUUID(),
  });
  if (!result.ok) {
    throw new Error(result.code);
  }
  const { id, memberId, role } = result.data;
  return { householdId: id, memberId, role, userId };
};

const addMember = async (
  householdId: string,
  role: MemberRole
): Promise<MemberContext> => {
  const userId = await addUser(role);
  const memberId = crypto.randomUUID();
  await db.insert(householdMembers).values({
    id: memberId,
    householdId,
    userId,
    role,
    status: "active",
    joinedAt: new Date(),
  });
  return { householdId, memberId, role, userId };
};

const auditTypes = async (householdId: string) => {
  const rows = await db
    .select({ type: auditLogs.eventType })
    .from(auditLogs)
    .where(eq(auditLogs.householdId, householdId));
  return rows.map((row) => row.type).sort();
};

const roleOf = async (memberId: string) => {
  const [row] = await db
    .select({ role: householdMembers.role })
    .from(householdMembers)
    .where(eq(householdMembers.id, memberId));
  return row?.role;
};

describe("FM-01 Family Space creation", () => {
  it("creates the household, Admin membership and audit row together", async () => {
    const admin = await addHousehold("Rumah A");
    expect(await findWorkspace(db, admin.userId)).toMatchObject({
      id: admin.householdId,
      name: "Rumah A",
      role: "admin",
      version: 1,
    });
    expect(await auditTypes(admin.householdId)).toEqual(["household_created"]);
  });

  it("returns the same household when a request is replayed (BR-18)", async () => {
    const userId = await addUser("Replay");
    const input = { name: "Rumah", requestId: crypto.randomUUID() };
    const results = await Promise.all([
      createHousehold(db, userId, input),
      createHousehold(db, userId, input),
    ]);
    const [first, second] = results;
    expect(first?.ok && second?.ok && first.data.id === second.data.id).toBe(
      true
    );
    const rows = await db
      .select()
      .from(households)
      .where(eq(households.createdBy, userId));
    expect(rows).toHaveLength(1);
  });

  it("refuses a second household for the same person", async () => {
    const admin = await addHousehold("Rumah A");
    expect(
      await createHousehold(db, admin.userId, {
        name: "Rumah B",
        requestId: crypto.randomUUID(),
      })
    ).toEqual({ ok: false, code: "already_in_household" });
  });

  it("rejects a blank name in the database itself", async () => {
    const userId = await addUser("Blank");
    await expect(
      createHousehold(db, userId, { name: "  ", requestId: "r" })
    ).rejects.toThrow();
    expect(await findWorkspace(db, userId)).toBeNull();
  });
});

describe("Household isolation (BR-09, BR-13)", () => {
  let a: MemberContext;
  let b: MemberContext;

  beforeEach(async () => {
    a = await addHousehold("Rumah A");
    b = await addHousehold("Rumah B");
  });

  it("lists only members of the caller's household", async () => {
    const members = await listMembers(db, a);
    expect(members.map((member) => member.id)).toEqual([a.memberId]);
  });

  it("cannot change a role in another household", async () => {
    const target = await addMember(b.householdId, "member");
    expect(
      await changeMemberRole(db, a, {
        memberId: target.memberId,
        role: "admin",
      })
    ).toEqual({ ok: false, code: "not_found" });
    expect(await roleOf(target.memberId)).toBe("member");
    expect(await auditTypes(a.householdId)).toEqual(["household_created"]);
  });

  it("gives a removed member no workspace", async () => {
    const member = await addMember(a.householdId, "member");
    await db
      .update(householdMembers)
      .set({ status: "removed" })
      .where(eq(householdMembers.id, member.memberId));
    expect(await findWorkspace(db, member.userId)).toBeNull();
  });
});

describe("FM-03 Roles and permissions", () => {
  let admin: MemberContext;

  beforeEach(async () => {
    admin = await addHousehold("Rumah");
  });

  it.each(["member", "limited"] as const)(
    "refuses a rename by %s",
    async (role) => {
      const member = await addMember(admin.householdId, role);
      expect(
        await renameHousehold(db, member, { name: "X", expectedVersion: 1 })
      ).toEqual({ ok: false, code: "forbidden" });
    }
  );

  it("lets a Co-Admin rename but not change roles", async () => {
    const coAdmin = await addMember(admin.householdId, "co_admin");
    const target = await addMember(admin.householdId, "member");
    expect(
      await renameHousehold(db, coAdmin, { name: "Baru", expectedVersion: 1 })
    ).toEqual({ ok: true, data: { name: "Baru", version: 2 } });
    expect(
      await changeMemberRole(db, coAdmin, {
        memberId: target.memberId,
        role: "admin",
      })
    ).toEqual({ ok: false, code: "forbidden" });
  });

  it("reports a stale rename instead of overwriting (BR-10)", async () => {
    await renameHousehold(db, admin, { name: "Pertama", expectedVersion: 1 });
    expect(
      await renameHousehold(db, admin, { name: "Kedua", expectedVersion: 1 })
    ).toEqual({ ok: false, code: "version_conflict" });
    expect((await findWorkspace(db, admin.userId))?.name).toBe("Pertama");
    expect(await auditTypes(admin.householdId)).toEqual([
      "household_created",
      "household_renamed",
    ]);
  });

  it("changes another member's role and records it", async () => {
    const target = await addMember(admin.householdId, "member");
    const change = { memberId: target.memberId, role: "co_admin" as const };
    expect((await changeMemberRole(db, admin, change)).ok).toBe(true);
    expect(await roleOf(target.memberId)).toBe("co_admin");
    expect(await auditTypes(admin.householdId)).toContain(
      "member_role_changed"
    );
  });

  it("keeps an Admin from changing their own role", async () => {
    expect(
      await changeMemberRole(db, admin, {
        memberId: admin.memberId,
        role: "member",
      })
    ).toEqual({ ok: false, code: "forbidden" });
  });

  it("rechecks the actor's role inside the write", async () => {
    const other = await addMember(admin.householdId, "admin");
    const target = await addMember(admin.householdId, "member");
    await changeMemberRole(db, admin, {
      memberId: other.memberId,
      role: "member",
    });
    // `other` still carries the old Admin context from before the demotion.
    expect(
      await changeMemberRole(db, other, {
        memberId: target.memberId,
        role: "admin",
      })
    ).toEqual({ ok: false, code: "not_found" });
  });
});

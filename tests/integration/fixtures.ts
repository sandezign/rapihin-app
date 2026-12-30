import { env } from "cloudflare:workers";
import { createDb } from "@/db/client";
import { householdMembers, user } from "@/db/schema";
import type { ItemFields } from "@/lib/inventory";
import type { MemberRole } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { createHousehold } from "@/server/households/service";
import { createItem, getItem } from "@/server/items/service";
import { createPlace } from "@/server/spaces/service";

export const db = createDb(env.DB);
export const uuid = () => crypto.randomUUID();

export const addUser = async (name: string): Promise<string> => {
  const id = uuid();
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

export const unwrap = <T>(
  result: { ok: true; data: T } | { ok: false; code: string }
): T => {
  if (!result.ok) {
    throw new Error(result.code);
  }
  return result.data;
};

export const addHousehold = async (name: string): Promise<MemberContext> => {
  const userId = await addUser(`${name} admin`);
  const created = unwrap(
    await createHousehold(db, userId, { name, requestId: uuid() })
  );
  return {
    householdId: created.id,
    memberId: created.memberId,
    role: created.role,
    timezone: created.timezone,
    userId,
  };
};

export const addMember = async (
  householdId: string,
  role: MemberRole
): Promise<MemberContext> => {
  const userId = await addUser(role);
  const memberId = uuid();
  await db.insert(householdMembers).values({
    id: memberId,
    householdId,
    userId,
    role,
    status: "active",
    joinedAt: new Date(),
  });
  return { householdId, memberId, role, timezone: "Asia/Jakarta", userId };
};

export const FIELDS: ItemFields = {
  name: "Paspor",
  category: "papers",
  condition: "good",
  ownerType: "shared",
  quantity: 1,
  notes: "",
};

export const addItem = async (
  member: MemberContext,
  fields: Partial<ItemFields> & { placeId?: string } = {}
): Promise<string> => {
  const { id } = unwrap(
    await createItem(db, member, {
      ...FIELDS,
      placeId: null,
      ...fields,
      requestId: uuid(),
    })
  );
  return id;
};

export const addPlace = async (
  member: MemberContext,
  name: string,
  parentId: string | null = null
): Promise<string> =>
  unwrap(await createPlace(db, member, { name, parentId, requestId: uuid() }))
    .id;

export const itemOf = async (member: MemberContext, id: string) =>
  unwrap(await getItem(db, member, id));

import { and, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { items, places } from "@/db/schema";
import type { Category, Condition, OwnerType } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import { auditIfChanged } from "@/server/audit";
import type { MemberContext } from "@/server/households/service";
import { createItem } from "@/server/items/service";
import { createPlace } from "@/server/spaces/service";

/**
 * A ready-made inventory for trying the app in local development (D-47). Every
 * record has a fixed request ID, so adding twice changes nothing and removing
 * finds exactly these records. The server functions refuse outside development.
 */

interface SamplePlace {
  name: string;
  parent?: string;
  requestId: string;
}

interface SampleItem {
  category: Category;
  condition: Condition;
  name: string;
  ownerType?: OwnerType;
  place?: string;
  quantity?: number;
  requestId: string;
}

const PLACES: SamplePlace[] = [
  { name: "Kamar tidur", requestId: "5a3f0000-0000-4000-8000-000000000001" },
  {
    name: "Lemari pakaian",
    parent: "Kamar tidur",
    requestId: "5a3f0000-0000-4000-8000-000000000002",
  },
  {
    name: "Rak atas",
    parent: "Lemari pakaian",
    requestId: "5a3f0000-0000-4000-8000-000000000003",
  },
  { name: "Ruang keluarga", requestId: "5a3f0000-0000-4000-8000-000000000004" },
  {
    name: "Rak buku",
    parent: "Ruang keluarga",
    requestId: "5a3f0000-0000-4000-8000-000000000005",
  },
  { name: "Dapur", requestId: "5a3f0000-0000-4000-8000-000000000006" },
  {
    name: "Laci",
    parent: "Dapur",
    requestId: "5a3f0000-0000-4000-8000-000000000007",
  },
  { name: "Gudang", requestId: "5a3f0000-0000-4000-8000-000000000008" },
];

const ITEMS: SampleItem[] = [
  {
    name: "Selimut tebal",
    category: "komono",
    condition: "good",
    quantity: 2,
    place: "Rak atas",
    requestId: "5a3f1000-0000-4000-8000-000000000001",
  },
  {
    name: "Kaus lama",
    category: "clothing",
    condition: "fair",
    quantity: 5,
    place: "Lemari pakaian",
    requestId: "5a3f1000-0000-4000-8000-000000000002",
  },
  {
    name: "Jaket hujan",
    category: "clothing",
    condition: "good",
    place: "Gudang",
    requestId: "5a3f1000-0000-4000-8000-000000000003",
  },
  {
    name: "Sepatu lari",
    category: "clothing",
    condition: "damaged",
    requestId: "5a3f1000-0000-4000-8000-000000000004",
  },
  {
    name: "Novel Laskar Pelangi",
    category: "books",
    condition: "good",
    place: "Rak buku",
    requestId: "5a3f1000-0000-4000-8000-000000000005",
  },
  {
    name: "Majalah lama",
    category: "books",
    condition: "fair",
    quantity: 12,
    place: "Gudang",
    requestId: "5a3f1000-0000-4000-8000-000000000006",
  },
  {
    name: "Buku resep",
    category: "books",
    condition: "good",
    place: "Dapur",
    requestId: "5a3f1000-0000-4000-8000-000000000007",
  },
  {
    name: "Paspor",
    category: "papers",
    condition: "good",
    ownerType: "personal",
    place: "Lemari pakaian",
    requestId: "5a3f1000-0000-4000-8000-000000000008",
  },
  {
    name: "Garansi kulkas",
    category: "papers",
    condition: "good",
    place: "Laci",
    requestId: "5a3f1000-0000-4000-8000-000000000009",
  },
  {
    name: "Kwitansi listrik",
    category: "papers",
    condition: "unknown",
    quantity: 20,
    place: "Laci",
    requestId: "5a3f1000-0000-4000-8000-00000000000a",
  },
  {
    name: "Rice cooker",
    category: "komono",
    condition: "good",
    place: "Dapur",
    requestId: "5a3f1000-0000-4000-8000-00000000000b",
  },
  {
    name: "Kabel charger",
    category: "komono",
    condition: "unknown",
    quantity: 4,
    place: "Laci",
    requestId: "5a3f1000-0000-4000-8000-00000000000c",
  },
  {
    name: "Mainan anak",
    category: "komono",
    condition: "fair",
    quantity: 8,
    place: "Ruang keluarga",
    requestId: "5a3f1000-0000-4000-8000-00000000000d",
  },
  {
    name: "Kipas angin",
    category: "komono",
    condition: "damaged",
    place: "Gudang",
    requestId: "5a3f1000-0000-4000-8000-00000000000e",
  },
  {
    name: "Album foto pernikahan",
    category: "sentimental",
    condition: "good",
    ownerType: "personal",
    place: "Rak buku",
    requestId: "5a3f1000-0000-4000-8000-00000000000f",
  },
  {
    name: "Surat dari nenek",
    category: "sentimental",
    condition: "good",
    ownerType: "personal",
    requestId: "5a3f1000-0000-4000-8000-000000000010",
  },
];

export const SAMPLE_NOTE = "Barang contoh untuk mencoba Rapihin.";
export const SAMPLE_ITEM_COUNT = ITEMS.length;

const ids = (records: { requestId: string }[]) =>
  JSON.stringify(records.map((record) => record.requestId));
const ITEM_REQUESTS = sql.raw(`(select value from json_each('${ids(ITEMS)}'))`);
const PLACE_REQUESTS = sql.raw(
  `(select value from json_each('${ids(PLACES)}'))`
);

/** Adds the sample rooms and items through the ordinary create functions. */
export const addSampleData = async (
  db: Database,
  member: MemberContext
): Promise<Result<{ added: number }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const placeIds = new Map<string, string>();
  for (const place of PLACES) {
    const parentId = place.parent ? placeIds.get(place.parent) : null;
    // biome-ignore lint/performance/noAwaitInLoops: a parent must exist before its children.
    const created = await createPlace(db, member, {
      name: place.name,
      parentId: parentId ?? null,
      requestId: place.requestId,
    });
    if (!created.ok) {
      return created;
    }
    placeIds.set(place.name, created.data.id);
  }
  const [existing] = await db
    .select({ count: sql<number>`count(*)` })
    .from(items)
    .where(
      and(
        eq(items.householdId, member.householdId),
        sql`items.creation_request_id in ${ITEM_REQUESTS}`
      )
    );
  if (existing?.count) {
    return ok({ added: 0 });
  }
  const created = await Promise.all(
    ITEMS.map((item) =>
      createItem(db, member, {
        name: item.name,
        category: item.category,
        condition: item.condition,
        ownerType: item.ownerType ?? "shared",
        quantity: item.quantity ?? 1,
        notes: SAMPLE_NOTE,
        placeId: item.place ? (placeIds.get(item.place) ?? null) : null,
        requestId: item.requestId,
      })
    )
  );
  const failed = created.find((result) => !result.ok);
  if (failed && !failed.ok) {
    return failed;
  }
  return ok({ added: ITEMS.length });
};

/**
 * Removes the sample items of this household that the member can see, with
 * their history, then the sample places left empty. Development only (D-47).
 */
export const removeSampleData = async (
  db: Database,
  member: MemberContext
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const sampleItems = sql`
    select id from items
    where household_id = ${member.householdId}
      and creation_request_id in ${ITEM_REQUESTS}
      and (owner_type = 'shared' or owner_member_id = ${member.memberId})`;
  const emptyPlaces = sql`
    select id from places
    where household_id = ${member.householdId}
      and creation_request_id in ${PLACE_REQUESTS}
      and not exists (select 1 from items where items.place_id = places.id)
      and not exists (select 1 from places as child where child.parent_id = places.id)`;
  await runAtomically(db, [
    auditIfChanged(
      {
        householdId: member.householdId,
        actorMemberId: member.memberId,
        resourceType: "household",
        resourceId: member.householdId,
        eventType: "sample_data_removed",
      },
      Date.now(),
      sql`exists (${sampleItems})`
    ),
    sql`delete from declutter_session_items where item_id in (${sampleItems})`,
    sql`delete from approval_requests where item_id in (${sampleItems})`,
    sql`delete from item_events where item_id in (${sampleItems})`,
    sql`delete from item_photos where item_id in (${sampleItems})`,
    sql`delete from items where id in (${sampleItems})`,
    // Sections, then storage, then rooms: each pass frees the level above.
    sql`delete from ${places} where id in (${emptyPlaces})`,
    sql`delete from ${places} where id in (${emptyPlaces})`,
    sql`delete from ${places} where id in (${emptyPlaces})`,
  ]);
  return ok(null);
};

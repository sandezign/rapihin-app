import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { itemEvents, items, places } from "@/db/schema";
import { decideItem } from "@/server/declutter/decisions";
import { getCategoryPhotos } from "@/server/declutter/progress";
import type { MemberContext } from "@/server/households/service";
import { addPhoto, readPhoto, removePhoto } from "@/server/items/photos";
import type { ItemFilters } from "@/server/items/service";
import {
  addQuantity,
  confirmLocation,
  createItem,
  findDuplicates,
  getItem,
  getOverview,
  listItems,
  moveItem,
  undoMove,
  updateItem,
} from "@/server/items/service";
import {
  arrangePlaces,
  createPlace,
  deletePlace,
  listPlaces,
  renamePlace,
} from "@/server/spaces/service";
import {
  addHousehold,
  addItem,
  addMember,
  addPlace,
  db,
  FIELDS,
  itemOf,
  uuid,
} from "./fixtures";

const NOT_FOUND = { ok: false, code: "not_found" };
const FORBIDDEN = { ok: false, code: "forbidden" };
const CONFLICT = { ok: false, code: "version_conflict" };

const namesFound = async (
  viewer: MemberContext,
  filters: Partial<ItemFilters> = {}
) => {
  const found = await listItems(db, viewer, {
    query: "",
    owner: "all",
    limit: 50,
    ...filters,
  });
  expect(found.total).toBe(found.items.length);
  return found.items.map((item) => item.name).sort();
};

/** Smallest valid structure: start, one EXIF segment holding `secret`, scan. */
const jpeg = (secret = "GPS") => {
  const text = new TextEncoder().encode(secret);
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    0,
    text.length + 2,
    ...text,
    0xff,
    0xda,
    0,
    2,
    1,
    2,
    3,
    0xff,
    0xd9,
  ]);
};

const photoFor = (itemId: string) => ({ itemId, full: jpeg(), thumb: jpeg() });

let admin: MemberContext;
let member: MemberContext;
let limited: MemberContext;
let outsider: MemberContext;

beforeEach(async () => {
  admin = await addHousehold("Rumah A");
  member = await addMember(admin.householdId, "member");
  limited = await addMember(admin.householdId, "limited");
  outsider = await addHousehold("Rumah B");
});

describe("FM-04 private items stay private", () => {
  let secret: string;

  beforeEach(async () => {
    const room = await addPlace(admin, "Kamar");
    secret = await addItem(member, {
      name: "Buku harian",
      ownerType: "personal",
      placeId: room,
    });
  });

  it("hides them from an Admin in lists, search, counts and duplicates", async () => {
    expect(await namesFound(admin)).toEqual([]);
    expect(await namesFound(admin, { query: "harian" })).toEqual([]);
    expect(await namesFound(admin, { query: "kamar" })).toEqual([]);
    expect(await getOverview(db, admin)).toEqual({
      items: 0,
      members: 3,
      placed: 0,
      released: 0,
      rooms: 1,
    });
    expect((await listPlaces(db, admin))[0]?.itemCount).toBe(0);
    expect(await findDuplicates(db, admin, "Buku harian")).toEqual([]);
    expect(await namesFound(member)).toEqual(["Buku harian"]);
  });

  it("refuses an Admin who knows the ID, exactly as if it did not exist", async () => {
    const target = { id: secret, expectedVersion: 1 };
    expect(await getItem(db, admin, secret)).toEqual(NOT_FOUND);
    expect(await getItem(db, admin, uuid())).toEqual(NOT_FOUND);
    expect(await updateItem(db, admin, { ...FIELDS, ...target })).toEqual(
      NOT_FOUND
    );
    expect(await moveItem(db, admin, { ...target, placeId: null })).toEqual(
      NOT_FOUND
    );
    expect(await confirmLocation(db, admin, target)).toEqual(NOT_FOUND);
    expect(await addQuantity(db, admin, { ...target, quantity: 1 })).toEqual(
      NOT_FOUND
    );
    expect(await addPhoto(db, env.PHOTOS, admin, photoFor(secret))).toEqual(
      NOT_FOUND
    );
    expect((await itemOf(member, secret)).version).toBe(1);
  });

  it("never uses their photos for a category on another member's Home", async () => {
    await addPhoto(db, env.PHOTOS, member, photoFor(secret));
    expect(await getCategoryPhotos(db, admin)).toEqual({});
    expect(await getCategoryPhotos(db, outsider)).toEqual({});
    expect(Object.keys(await getCategoryPhotos(db, member))).toEqual([
      "papers",
    ]);
  });

  it("hides their photos", async () => {
    const added = await addPhoto(db, env.PHOTOS, member, photoFor(secret));
    const id = added.ok ? added.data.id : "";
    const read = (viewer: MemberContext) =>
      readPhoto(db, env.PHOTOS, viewer, { id, size: "full" });
    expect(await read(member)).not.toBeNull();
    expect(await read(admin)).toBeNull();
    expect(await read(outsider)).toBeNull();
    expect(await removePhoto(db, env.PHOTOS, admin, id)).toEqual(NOT_FOUND);
  });
});

describe("household isolation", () => {
  it("shares nothing between households", async () => {
    const id = await addItem(admin);
    const room = await addPlace(admin, "Dapur");
    expect(await namesFound(outsider)).toEqual([]);
    expect(await listPlaces(db, outsider)).toEqual([]);
    expect(await getItem(db, outsider, id)).toEqual(NOT_FOUND);
    expect(
      await renamePlace(db, outsider, {
        id: room,
        name: "X",
        expectedVersion: 1,
      })
    ).toEqual(CONFLICT);
    expect(await deletePlace(db, outsider, room)).toEqual(NOT_FOUND);
    expect(
      await createPlace(db, outsider, {
        name: "Rak",
        parentId: room,
        requestId: uuid(),
      })
    ).toEqual(NOT_FOUND);
  });

  it("refuses another household's place for an item", async () => {
    const room = await addPlace(outsider, "Dapur");
    const id = await addItem(admin);
    expect(
      await createItem(db, admin, {
        ...FIELDS,
        placeId: room,
        requestId: uuid(),
      })
    ).toEqual(NOT_FOUND);
    expect(
      await moveItem(db, admin, { id, placeId: room, expectedVersion: 1 })
    ).toEqual(NOT_FOUND);
  });

  it("is also enforced by the database itself (BR-13)", async () => {
    const room = await addPlace(outsider, "Dapur");
    const id = await addItem(admin);
    await expect(
      db.update(items).set({ placeId: room }).where(eq(items.id, id))
    ).rejects.toThrow();
    await expect(
      db
        .update(items)
        .set({ ownerType: "personal", ownerMemberId: outsider.memberId })
        .where(eq(items.id, id))
    ).rejects.toThrow();
  });
});

describe("Limited members", () => {
  it("can view shared items but change nothing", async () => {
    const id = await addItem(admin);
    const target = { id, expectedVersion: 1 };
    expect(await namesFound(limited)).toEqual(["Paspor"]);
    const refused = await Promise.all([
      createItem(db, limited, { ...FIELDS, placeId: null, requestId: uuid() }),
      updateItem(db, limited, { ...FIELDS, ...target }),
      moveItem(db, limited, { ...target, placeId: null }),
      confirmLocation(db, limited, target),
      createPlace(db, limited, {
        name: "X",
        parentId: null,
        requestId: uuid(),
      }),
      renamePlace(db, limited, { ...target, name: "X" }),
      deletePlace(db, limited, id),
      addPhoto(db, env.PHOTOS, limited, photoFor(id)),
      removePhoto(db, env.PHOTOS, limited, id),
    ]);
    expect(refused).toEqual(refused.map(() => FORBIDDEN));
  });
});

describe("items", () => {
  it("creates one item when a request is repeated (BR-18)", async () => {
    const input = { ...FIELDS, placeId: null, requestId: uuid() };
    const [first, second] = await Promise.all([
      createItem(db, admin, input),
      createItem(db, admin, input),
    ]);
    expect(first).toEqual(second);
    expect(await namesFound(admin)).toEqual(["Paspor"]);
  });

  it.each([0, -1, 1.5])(
    "rejects quantity %s in the database",
    async (quantity) => {
      await expect(addItem(admin, { quantity })).rejects.toThrow();
    }
  );

  it("reports a stale edit instead of overwriting (BR-10)", async () => {
    const id = await addItem(admin);
    const edit = { ...FIELDS, id, expectedVersion: 1 };
    expect((await updateItem(db, admin, { ...edit, quantity: 3 })).ok).toBe(
      true
    );
    expect(await updateItem(db, member, { ...edit, quantity: 9 })).toEqual(
      CONFLICT
    );
    const item = await itemOf(admin, id);
    expect(item.quantity).toBe(3);
    expect(item.events.map((event) => event.type)).toEqual([
      "updated",
      "created",
    ]);
    expect(item.events[0]?.quantity).toEqual({ from: 1, to: 3 });
  });

  it("lets only the recorder turn a shared item into a personal one", async () => {
    const id = await addItem(member);
    const claim = {
      ...FIELDS,
      id,
      expectedVersion: 1,
      ownerType: "personal" as const,
    };
    expect(await updateItem(db, admin, claim)).toEqual(FORBIDDEN);
    expect((await updateItem(db, member, claim)).ok).toBe(true);
    expect(await getItem(db, admin, id)).toEqual(NOT_FOUND);
  });

  it("records moves and clears the physical confirmation (BR-05, BR-03)", async () => {
    const room = await addPlace(admin, "Kamar");
    const drawer = await addPlace(admin, "Laci", room);
    const id = await addItem(admin, { placeId: room });
    await confirmLocation(db, member, { id, expectedVersion: 1 });
    expect((await itemOf(admin, id)).locationConfirmedAt).not.toBeNull();
    await moveItem(db, admin, { id, placeId: drawer, expectedVersion: 2 });
    const item = await itemOf(admin, id);
    expect(item.placePath).toEqual(["Kamar", "Laci"]);
    expect(item.locationConfirmedAt).toBeNull();
    expect(item.events[0]).toMatchObject({
      type: "moved",
      from: ["Kamar"],
      to: ["Kamar", "Laci"],
    });
  });

  it("suggests possible duplicates without blocking them (BR-04)", async () => {
    await addItem(admin, { name: "Charger laptop" });
    const names = async (name: string) =>
      (await findDuplicates(db, admin, name)).map((item) => item.name);
    expect(await names("  charger   LAPTOP ")).toEqual(["Charger laptop"]);
    expect(await names("Charger")).toEqual(["Charger laptop"]);
    expect(await names("Kursi")).toEqual([]);
    await addItem(admin, { name: "Charger laptop" });
    expect(await namesFound(admin)).toHaveLength(2);
  });
});

describe("IV-05 adding to an item that is already recorded", () => {
  it("adds once to the version the person saw, and records it", async () => {
    const id = await addItem(admin, { quantity: 2 });
    const change = { id, expectedVersion: 1, quantity: 3 };
    expect(await addQuantity(db, member, change)).toEqual({
      ok: true,
      data: null,
    });
    expect(await addQuantity(db, member, change)).toEqual(CONFLICT);
    const item = await itemOf(admin, id);
    expect(item.quantity).toBe(5);
    expect(item.events[0]).toMatchObject({
      type: "updated",
      quantity: { from: 2, to: 5 },
    });
  });

  it("refuses limited members, other households and impossible totals", async () => {
    const id = await addItem(admin, { quantity: 99_999 });
    const change = { id, expectedVersion: 1, quantity: 2 };
    expect(await addQuantity(db, limited, change)).toEqual(FORBIDDEN);
    expect(await addQuantity(db, outsider, change)).toEqual(NOT_FOUND);
    expect(await addQuantity(db, admin, change)).toEqual({
      ok: false,
      code: "quantity_limit",
    });
    expect((await itemOf(admin, id)).quantity).toBe(99_999);
  });

  it("refuses an item that is waiting to leave (D-24)", async () => {
    const id = await addItem(admin);
    await decideItem(db, admin, {
      id,
      expectedVersion: 1,
      decision: "donate",
      reviewOn: null,
    });
    const { version } = await itemOf(admin, id);
    expect(
      await addQuantity(db, admin, {
        id,
        expectedVersion: version,
        quantity: 1,
      })
    ).toEqual(CONFLICT);
  });
});

describe("FD-01 and FD-03 search", () => {
  let wardrobe: string;
  let room: string;

  beforeEach(async () => {
    room = await addPlace(admin, "Kamar utama");
    wardrobe = await addPlace(admin, "Lemari", room);
    await addItem(admin, {
      name: "Kemeja batik",
      category: "clothing",
      placeId: wardrobe,
    });
    await addItem(admin, {
      name: "Paspor",
      ownerType: "personal",
      placeId: room,
    });
    await addItem(admin, { name: "100% wol", category: "clothing" });
  });

  it("matches name, category in either language, and location", async () => {
    expect(await namesFound(admin, { query: "BATIK" })).toEqual([
      "Kemeja batik",
    ]);
    expect(await namesFound(admin, { query: "pakaian" })).toHaveLength(2);
    expect(await namesFound(admin, { query: "clothing" })).toHaveLength(2);
    expect(await namesFound(admin, { query: "kamar" })).toHaveLength(2);
    expect(await namesFound(admin, { query: "batik kamar" })).toEqual([
      "Kemeja batik",
    ]);
    expect(await namesFound(admin, { query: "batik dapur" })).toEqual([]);
  });

  it("treats special characters as plain text", async () => {
    expect(await namesFound(admin, { query: "100%" })).toEqual(["100% wol"]);
    expect(await namesFound(admin, { query: "%" })).toEqual(["100% wol"]);
    expect(await namesFound(admin, { query: "' or 1=1 --" })).toEqual([]);
  });

  it("filters by owner and by place, including what is nested in it", async () => {
    expect(await namesFound(admin, { owner: "mine" })).toEqual(["Paspor"]);
    expect(await namesFound(admin, { owner: "shared" })).toHaveLength(2);
    expect(await namesFound(admin, { placeId: room })).toHaveLength(2);
    expect(await namesFound(admin, { placeId: wardrobe })).toEqual([
      "Kemeja batik",
    ]);
    expect(await namesFound(admin, { placeId: "none" })).toEqual(["100% wol"]);
  });
});

describe("spaces", () => {
  it("nests rooms, storage and sections, and nothing deeper (BR-14)", async () => {
    const room = await addPlace(admin, "Kamar");
    const storage = await addPlace(admin, "Lemari", room);
    const section = await addPlace(admin, "Laci", storage);
    expect(
      (await listPlaces(db, admin)).map((place) => [place.type, ...place.path])
    ).toEqual([
      ["room", "Kamar"],
      ["storage", "Kamar", "Lemari"],
      ["section", "Kamar", "Lemari", "Laci"],
    ]);
    expect(
      await createPlace(db, admin, {
        name: "Kotak",
        parentId: section,
        requestId: uuid(),
      })
    ).toEqual(NOT_FOUND);
  });

  it("keeps every item when a room is deleted, private ones included", async () => {
    const room = await addPlace(admin, "Kamar");
    const drawer = await addPlace(
      admin,
      "Laci",
      await addPlace(admin, "Lemari", room)
    );
    const other = await addPlace(admin, "Dapur");
    const shared = await addItem(admin, { placeId: room });
    const secret = await addItem(member, {
      ownerType: "personal",
      placeId: drawer,
    });
    const elsewhere = await addItem(admin, { placeId: other });

    expect(await deletePlace(db, admin, room)).toEqual({
      ok: true,
      data: null,
    });
    expect((await listPlaces(db, admin)).map((place) => place.name)).toEqual([
      "Dapur",
    ]);
    expect((await itemOf(admin, elsewhere)).placePath).toEqual(["Dapur"]);
    expect((await itemOf(admin, shared)).placeId).toBeNull();
    expect((await itemOf(member, secret)).events[0]).toMatchObject({
      type: "moved",
      from: ["Kamar", "Lemari", "Laci"],
      to: null,
    });
    expect(await deletePlace(db, admin, room)).toEqual(NOT_FOUND);
    expect(await db.select().from(places).where(eq(places.id, drawer))).toEqual(
      []
    );
  });
});

describe("D-50 arranging places", () => {
  const namesIn = async (parentId: string) =>
    (await listPlaces(db, admin))
      .filter((place) => place.parentId === parentId)
      .map((place) => place.name);

  it("keeps one order for the family, and puts a new place last", async () => {
    const room = await addPlace(admin, "Kamar");
    const desk = await addPlace(admin, "Meja", room);
    const wardrobe = await addPlace(admin, "Lemari", room);
    expect(await namesIn(room)).toEqual(["Lemari", "Meja"]);

    const order = {
      parentId: room,
      places: [
        { id: desk, expectedVersion: 1 },
        { id: wardrobe, expectedVersion: 1 },
      ],
    };
    expect(await arrangePlaces(db, member, order)).toMatchObject({ ok: true });
    expect(await namesIn(room)).toEqual(["Meja", "Lemari"]);
    await addPlace(admin, "Ambalan", room);
    expect(await namesIn(room)).toEqual(["Meja", "Lemari", "Ambalan"]);
    // The same request again carries old versions and misses the new place.
    expect(await arrangePlaces(db, admin, order)).toEqual(CONFLICT);
    expect(await namesIn(room)).toEqual(["Meja", "Lemari", "Ambalan"]);
  });

  it("refuses Limited members, outsiders and places from elsewhere", async () => {
    const room = await addPlace(admin, "Kamar");
    const first = await addPlace(admin, "Lemari", room);
    const second = await addPlace(admin, "Meja", room);
    const nested = await addPlace(admin, "Laci", first);
    const swap = (ids: string[]) => ({
      parentId: room,
      places: ids.map((id) => ({ id, expectedVersion: 1 })),
    });
    expect(await arrangePlaces(db, limited, swap([second, first]))).toEqual(
      FORBIDDEN
    );
    for (const [caller, ids] of [
      [outsider, [second, first]],
      [admin, [second, nested]],
      [admin, [second, second]],
      [admin, [second]],
    ] as const) {
      expect(await arrangePlaces(db, caller, swap([...ids]))).toEqual(CONFLICT);
    }
    expect(await namesIn(room)).toEqual(["Lemari", "Meja"]);
  });
});

describe("D-50 taking back a move", () => {
  it("returns the item, its found date and its decision", async () => {
    const room = await addPlace(admin, "Kamar");
    const kitchen = await addPlace(admin, "Dapur");
    const id = await addItem(admin, { placeId: room });
    await confirmLocation(db, admin, { id, expectedVersion: 1 });
    await decideItem(db, admin, {
      id,
      expectedVersion: 2,
      decision: "relocate",
      reviewOn: null,
    });
    const before = await itemOf(admin, id);
    await moveItem(db, admin, { id, placeId: kitchen, expectedVersion: 3 });
    expect((await itemOf(admin, id)).decision).toBe("keep");

    const moved = { id, expectedVersion: 4 };
    expect(await undoMove(db, admin, moved)).toMatchObject({ ok: true });
    const after = await itemOf(admin, id);
    expect(after).toMatchObject({
      decision: "relocate",
      placePath: ["Kamar"],
      locationConfirmedAt: before.locationConfirmedAt,
      locationUpdatedAt: before.locationUpdatedAt,
    });
    expect(after.events[0]).toMatchObject({ from: ["Dapur"], to: ["Kamar"] });
    expect(await undoMove(db, admin, { id, expectedVersion: 5 })).toEqual(
      CONFLICT
    );
  });

  it("is only for the member who moved it, right after", async () => {
    const room = await addPlace(admin, "Kamar");
    const id = await addItem(admin);
    await moveItem(db, admin, { id, placeId: room, expectedVersion: 1 });
    const moved = { id, expectedVersion: 2 };
    expect(await undoMove(db, limited, moved)).toEqual(FORBIDDEN);
    expect(await undoMove(db, outsider, moved)).toEqual(NOT_FOUND);
    expect(await undoMove(db, member, moved)).toEqual(CONFLICT);
    await confirmLocation(db, admin, moved);
    expect(await undoMove(db, admin, { id, expectedVersion: 3 })).toEqual(
      CONFLICT
    );
    expect((await itemOf(admin, id)).placeId).toBe(room);

    const secret = await addItem(member, { ownerType: "personal" });
    await moveItem(db, member, {
      id: secret,
      placeId: room,
      expectedVersion: 1,
    });
    expect(
      await undoMove(db, admin, { id: secret, expectedVersion: 2 })
    ).toEqual(NOT_FOUND);
  });
});

describe("IV-06 photos", () => {
  it("removes embedded metadata before storing", async () => {
    const itemId = await addItem(admin);
    const added = await addPhoto(db, env.PHOTOS, admin, {
      itemId,
      full: jpeg("GPS-6.2,106.8"),
      thumb: jpeg(),
    });
    const id = added.ok ? added.data.id : "";
    const stored = await new Response(
      await readPhoto(db, env.PHOTOS, admin, { id, size: "full" })
    ).text();
    expect(stored.length).toBeGreaterThan(0);
    expect(stored).not.toContain("GPS");
  });

  it("refuses files that are not JPEG and leaves nothing behind", async () => {
    const itemId = await addItem(admin);
    const html = new TextEncoder().encode("<script>alert(1)</script>");
    expect(
      await addPhoto(db, env.PHOTOS, admin, {
        itemId,
        full: html,
        thumb: jpeg(),
      })
    ).toEqual({ ok: false, code: "photo_invalid" });
    const prefix = `${admin.householdId}/`;
    expect((await env.PHOTOS.list({ prefix })).objects).toEqual([]);
  });

  it("stops at six photos, even when uploads arrive together", async () => {
    const itemId = await addItem(admin);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        addPhoto(db, env.PHOTOS, admin, photoFor(itemId))
      )
    );
    expect(results.filter((result) => result.ok)).toHaveLength(6);
    const prefix = `${admin.householdId}/`;
    expect((await env.PHOTOS.list({ prefix })).objects).toHaveLength(12);
  });

  it("deletes the stored files with the photo and logs it", async () => {
    const itemId = await addItem(admin);
    const added = await addPhoto(db, env.PHOTOS, admin, photoFor(itemId));
    await removePhoto(db, env.PHOTOS, admin, added.ok ? added.data.id : "");
    const prefix = `${admin.householdId}/`;
    expect((await env.PHOTOS.list({ prefix })).objects).toEqual([]);
    const events = await db
      .select()
      .from(itemEvents)
      .where(eq(itemEvents.itemId, itemId));
    expect(events.map((event) => event.type).sort()).toEqual([
      "created",
      "photo_added",
      "photo_removed",
    ]);
  });
});

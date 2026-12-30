import { beforeEach, describe, expect, it } from "vitest";
import type { MemberContext } from "@/server/households/service";
import { listItems } from "@/server/items/service";
import {
  addSampleData,
  removeSampleData,
  SAMPLE_ITEM_COUNT,
} from "@/server/samples/service";
import { listPlaces } from "@/server/spaces/service";
import { addHousehold, addItem, addMember, db, unwrap } from "./fixtures";

const PERSONAL_SAMPLES = 3;

let admin: MemberContext;
let member: MemberContext;
let limited: MemberContext;
let outsider: MemberContext;

const count = async (who: MemberContext) =>
  (await listItems(db, who, { query: "", owner: "all", limit: 100 })).total;

beforeEach(async () => {
  admin = await addHousehold("Rumah A");
  member = await addMember(admin.householdId, "member");
  limited = await addMember(admin.householdId, "limited");
  outsider = await addHousehold("Rumah B");
});

describe("sample data for local trials (D-47)", () => {
  it("adds the sample places and items once, following the visibility rule", async () => {
    expect(await addSampleData(db, admin)).toEqual({
      ok: true,
      data: { added: SAMPLE_ITEM_COUNT },
    });
    expect(await count(admin)).toBe(SAMPLE_ITEM_COUNT);
    expect(await count(member)).toBe(SAMPLE_ITEM_COUNT - PERSONAL_SAMPLES);
    expect(await listPlaces(db, admin)).toHaveLength(8);
    expect(await count(outsider)).toBe(0);

    expect(await addSampleData(db, admin)).toEqual({
      ok: true,
      data: { added: 0 },
    });
    expect(await count(admin)).toBe(SAMPLE_ITEM_COUNT);
  });

  it("refuses a limited member", async () => {
    expect(await addSampleData(db, limited)).toEqual({
      ok: false,
      code: "forbidden",
    });
    expect(await removeSampleData(db, limited)).toEqual({
      ok: false,
      code: "forbidden",
    });
  });

  it("removes only the samples and keeps a place that real items use", async () => {
    unwrap(await addSampleData(db, admin));
    const kitchen = (await listPlaces(db, admin)).find(
      (place) => place.name === "Dapur"
    );
    const real = await addItem(admin, {
      name: "Panci kesayangan",
      placeId: kitchen?.id,
    });
    await addItem(outsider, { name: "Barang tetangga" });

    // A member can't see the admin's personal samples, so those stay.
    unwrap(await removeSampleData(db, member));
    expect(await count(admin)).toBe(PERSONAL_SAMPLES + 1);

    unwrap(await removeSampleData(db, admin));
    const left = await listItems(db, admin, {
      query: "",
      owner: "all",
      limit: 100,
    });
    expect(left.items.map((item) => item.id)).toEqual([real]);
    expect((await listPlaces(db, admin)).map((place) => place.name)).toEqual([
      "Dapur",
    ]);
    expect(await count(outsider)).toBe(1);
  });
});

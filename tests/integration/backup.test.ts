import { describe, expect, it } from "vitest";
import { exportHousehold } from "@/server/backup/service";
import { addHousehold, addItem, addMember, addPlace, db } from "./fixtures";

describe("export (D-11)", () => {
  it("holds what the member can see, with places and history", async () => {
    const admin = await addHousehold("Export");
    const room = await addPlace(admin, "Dapur");
    await addItem(admin, { name: "Panci", placeId: room });
    const copy = await exportHousehold(db, admin);
    expect(copy).toMatchObject({
      format: "rapihin-export",
      version: 1,
      household: { name: "Export" },
      places: [{ name: "Dapur", path: ["Dapur"] }],
      items: [{ name: "Panci", placePath: ["Dapur"] }],
    });
    expect(copy.items[0]?.history.map((event) => event.type)).toEqual([
      "created",
    ]);
  });

  it("never includes another member's personal items or other households", async () => {
    const admin = await addHousehold("Export private");
    const child = await addMember(admin.householdId, "member");
    await addItem(child, { name: "Diary", ownerType: "personal" });
    const other = await addHousehold("Export other");
    await addItem(other, { name: "Tetangga" });
    const copy = await exportHousehold(db, admin);
    expect(copy.items.map((item) => item.name)).toEqual([]);
    expect(
      (await exportHousehold(db, child)).items.map((item) => item.name)
    ).toEqual(["Diary"]);
  });
});

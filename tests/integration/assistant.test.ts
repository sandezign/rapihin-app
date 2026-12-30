import { describe, expect, it } from "vitest";
import type { AssistantReply } from "@/lib/assistant/reply";
import { adviseOn, interpretSearch, respond } from "@/server/assistant/service";
import type { MemberContext } from "@/server/households/service";
import {
  addHousehold,
  addItem,
  addMember,
  addPlace,
  db,
  itemOf,
  unwrap,
} from "./fixtures";

const ask = async (member: MemberContext, message: string) =>
  unwrap(await respond(db, member, message));

const foundNames = (reply: AssistantReply) =>
  reply.kind === "found" ? reply.items.map((item) => item.name).sort() : [];

describe("assistant answers (AI-01, AI-03)", () => {
  it("finds shared items and the asker's own personal items", async () => {
    const admin = await addHousehold("Keluarga Sari");
    const study = await addPlace(admin, "Ruang Kerja");
    await addItem(admin, { name: "Paspor", placeId: study });
    const reply = await ask(admin, "Paspor di mana?");
    expect(reply).toMatchObject({ kind: "found", total: 1 });
    expect(reply.kind === "found" && reply.items[0]?.placePath).toEqual([
      "Ruang Kerja",
    ]);
  });

  it("never reveals another member's personal item, even to an Admin", async () => {
    const admin = await addHousehold("Keluarga Budi");
    const child = await addMember(admin.householdId, "member");
    await addItem(child, { name: "Diary Rahasia", ownerType: "personal" });
    expect(await ask(admin, "Diary Rahasia di mana?")).toEqual({
      kind: "not_found",
      query: "diary rahasia",
    });
    expect(await ask(admin, "Berapa diary?")).toMatchObject({ total: 0 });
    expect(await ask(admin, "Should I keep the diary rahasia?")).toMatchObject({
      kind: "not_found",
    });
    expect(foundNames(await ask(child, "Diary Rahasia di mana?"))).toEqual([
      "Diary Rahasia",
    ]);
  });

  it("never reaches into another household", async () => {
    const ours = await addHousehold("Ours");
    const theirs = await addHousehold("Theirs");
    await addItem(theirs, { name: "Kunci Mobil" });
    expect(await ask(ours, "Kunci mobil di mana?")).toMatchObject({
      kind: "not_found",
    });
  });

  it("counts what needs review without counting hidden items", async () => {
    const admin = await addHousehold("Review");
    const other = await addMember(admin.householdId, "member");
    await addItem(admin, { name: "Payung" });
    await addItem(other, { name: "Jurnal", ownerType: "personal" });
    expect(await ask(admin, "Apa yang perlu ditinjau?")).toEqual({
      kind: "review",
      noLocation: 1,
      toReview: 1,
      unconfirmed: 0,
    });
  });
});

describe("assistant drafts (AI-05)", () => {
  it("drafts a move but changes nothing", async () => {
    const admin = await addHousehold("Move");
    const id = await addItem(admin, { name: "Paspor" });
    const study = await addPlace(admin, "Ruang Kerja");
    const reply = await ask(admin, "Pindahkan paspor ke ruang kerja");
    expect(reply).toMatchObject({
      kind: "move_draft",
      item: { id },
      to: { id: study, path: ["Ruang Kerja"] },
    });
    expect((await itemOf(admin, id)).placeId).toBeNull();
  });

  it("asks which one when several items match", async () => {
    const admin = await addHousehold("Choose");
    await addPlace(admin, "Gudang");
    await addItem(admin, { name: "Kabel HDMI" });
    await addItem(admin, { name: "Kabel USB" });
    expect(await ask(admin, "Pindahkan kabel ke gudang")).toMatchObject({
      kind: "choose",
      next: "move",
    });
  });

  it("refuses to draft changes for a Limited member", async () => {
    const admin = await addHousehold("Limited");
    const limited = await addMember(admin.householdId, "limited");
    await addPlace(admin, "Gudang");
    await addItem(admin, { name: "Tenda" });
    expect(await ask(limited, "Pindahkan tenda ke gudang")).toEqual({
      kind: "not_allowed",
    });
    expect(await ask(limited, "Tambah 2 kaos")).toEqual({
      kind: "not_allowed",
    });
    expect(foundNames(await ask(limited, "tenda di mana"))).toEqual(["Tenda"]);
  });

  it("drafts a new item with a suggested category", async () => {
    const admin = await addHousehold("Add");
    const room = await addPlace(admin, "Kamar");
    expect(await ask(admin, "Tambah 3 kaos ke kamar")).toEqual({
      kind: "add_draft",
      name: "kaos",
      quantity: 3,
      category: "clothing",
      categorySuggested: true,
      placeId: room,
      placePath: ["Kamar"],
      placeText: null,
    });
  });

  it("gives guidance on one item without deciding", async () => {
    const admin = await addHousehold("Decide");
    const id = await addItem(admin, {
      name: "Jaket lama",
      condition: "damaged",
    });
    const reply = await ask(admin, "Should I keep jaket lama?");
    expect(reply).toMatchObject({
      kind: "decide",
      item: { id },
      guidance: { suggestion: "repair" },
    });
    expect((await itemOf(admin, id)).decision).toBe("unevaluated");
  });
});

describe("plain-language item search (FD-02)", () => {
  it("turns a sentence into filters scoped to the household's places", async () => {
    const admin = await addHousehold("Search");
    const room = await addPlace(admin, "Kamar Anak");
    expect(
      unwrap(await interpretSearch(db, admin, "buku di kamar anak"))
    ).toEqual({
      owner: "all",
      query: "",
      category: "books",
      placeId: room,
    });
    const other = await addHousehold("Other");
    expect(
      unwrap(await interpretSearch(db, other, "buku di kamar anak"))
    ).toEqual({
      owner: "all",
      query: "kamar anak",
      category: "books",
    });
  });
});

describe("advice on a picked item (AI-04)", () => {
  it("refuses an item the member cannot see", async () => {
    const admin = await addHousehold("Advice");
    const child = await addMember(admin.householdId, "member");
    const hidden = await addItem(child, {
      name: "Surat",
      ownerType: "personal",
    });
    expect(await adviseOn(db, admin, hidden)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(unwrap(await adviseOn(db, child, hidden))).toMatchObject({
      kind: "decide",
      item: { id: hidden },
    });
  });
});

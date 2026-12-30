import { describe, expect, it } from "vitest";
import { suggestCategory } from "@/lib/assistant/category";
import { guide } from "@/lib/assistant/guidance";
import { planSearch, readIntent } from "@/lib/assistant/intent";
import type { Place } from "@/lib/inventory";

const place = (id: string, name: string, path = [name]): Place => ({
  id,
  name,
  path,
  parentId: null,
  type: "room",
  itemCount: 0,
  version: 1,
});

const PLACES = [
  place("p-kamar", "Kamar"),
  place("p-utama", "Kamar Tidur Utama"),
  place("p-study", "Study"),
  place("p-kerja", "Ruang Kerja"),
];

describe("category suggestion (IV-04)", () => {
  it("recognizes common words in both languages", () => {
    expect(suggestCategory("Kaos hitam")).toBe("clothing");
    expect(suggestCategory("Winter jacket")).toBe("clothing");
    expect(suggestCategory("Novel Laskar Pelangi")).toBe("books");
    expect(suggestCategory("Paspor Ibu")).toBe("papers");
    expect(suggestCategory("Album foto nikah")).toBe("sentimental");
    expect(suggestCategory("Obeng set")).toBe("komono");
    expect(suggestCategory("Kartu Keluarga")).toBe("papers");
  });

  it("stays quiet when unsure", () => {
    expect(suggestCategory("Benda aneh")).toBeNull();
    expect(suggestCategory("")).toBeNull();
    // Part of a word is not a match.
    expect(suggestCategory("Bukuan")).toBeNull();
  });
});

describe("plain-language search (FD-02)", () => {
  it("drops filler words and keeps what to look for", () => {
    expect(planSearch("Paspor di mana?", PLACES)).toEqual({
      owner: "all",
      query: "paspor",
    });
    expect(planSearch("Where is the passport", PLACES)).toEqual({
      owner: "all",
      query: "passport",
    });
  });

  it("limits to personal items only when asked", () => {
    expect(planSearch("charger milikku", PLACES)).toEqual({
      owner: "mine",
      query: "charger",
    });
  });

  it("turns places, categories and ownership into filters", () => {
    // "my" is how people talk, not a filter; "mine" is.
    expect(planSearch("my books in the study", PLACES)).toEqual({
      owner: "all",
      query: "",
      category: "books",
      placeId: "p-study",
    });
    expect(planSearch("buku bersama di kamar tidur utama", PLACES)).toEqual({
      owner: "shared",
      query: "",
      category: "books",
      placeId: "p-utama",
    });
  });
});

describe("reading a message (AI-01)", () => {
  it("finds items", () => {
    expect(readIntent("Dompet Ayah di mana?", PLACES)).toEqual({
      type: "find",
      search: { owner: "all", query: "dompet ayah" },
    });
  });

  it("prepares a move with the named place", () => {
    const intent = readIntent("Pindahkan paspor ke ruang kerja", PLACES);
    expect(intent).toMatchObject({
      type: "move",
      search: { query: "paspor" },
      place: { id: "p-kerja" },
    });
    expect(readIntent("Move passport to the garage", PLACES)).toMatchObject({
      type: "move",
      place: null,
    });
  });

  it("prepares a new item with quantity and place", () => {
    expect(readIntent("Tambah 3 kaos ke kamar", PLACES)).toEqual({
      type: "add",
      name: "kaos",
      quantity: 3,
      placeId: "p-kamar",
    });
    expect(readIntent("Tambah 2 kaos ke garasi", PLACES)).toEqual({
      type: "add",
      name: "kaos",
      quantity: 2,
      placeText: "garasi",
    });
    expect(readIntent("add winter jacket", PLACES)).toEqual({
      type: "add",
      name: "winter jacket",
      quantity: 1,
    });
  });

  it("recognizes decisions, counts, review and help", () => {
    expect(readIntent("Should I keep the old jacket?", PLACES)).toMatchObject({
      type: "decide",
      search: { query: "old jacket" },
    });
    expect(
      readIntent("Simpan atau donasikan kemeja batik", PLACES)
    ).toMatchObject({ type: "decide", search: { query: "kemeja batik" } });
    expect(readIntent("Berapa banyak buku?", PLACES)).toMatchObject({
      type: "count",
      search: { category: "books" },
    });
    expect(readIntent("Apa yang perlu ditinjau?", PLACES)).toEqual({
      type: "review",
    });
    expect(readIntent("Terima kasih", PLACES)).toEqual({ type: "help" });
    expect(readIntent("   ", PLACES)).toEqual({ type: "help" });
  });
});

describe("decision guidance (AI-04)", () => {
  const base = {
    category: "komono" as const,
    condition: "good" as const,
    decision: "unevaluated" as const,
    duplicates: 0,
    placeId: "p",
    locationConfirmedAt: null,
    locationUpdatedAt: Date.now(),
    now: Date.now(),
  };

  it("never suggests giving something away", () => {
    for (const condition of ["damaged", "fair", "good"] as const) {
      const { suggestion } = guide({ ...base, condition, duplicates: 3 });
      expect(["sell", "donate", "recycle", "discard"]).not.toContain(
        suggestion
      );
    }
  });

  it("explains its pointers", () => {
    expect(guide({ ...base, condition: "damaged" })).toEqual({
      suggestion: "repair",
      reasons: ["damaged", "joy_question"],
    });
    expect(guide({ ...base, category: "sentimental" }).suggestion).toBe(
      "review_later"
    );
    expect(guide({ ...base, placeId: null }).reasons).toContain("no_location");
    expect(guide({ ...base, duplicates: 2 }).reasons).toContain("duplicates");
    const old = Date.now() - 400 * 86_400_000;
    expect(guide({ ...base, locationUpdatedAt: old }).reasons).toContain(
      "not_seen"
    );
  });
});

describe("photo suggestion (IV-02, AI-02)", () => {
  it("reads a name from a descriptive file name only", async () => {
    const { nameFromFile } = await import("@/lib/assistant/photo");
    expect(nameFromFile("jaket-hitam_01.jpg")).toBe("Jaket hitam");
    expect(nameFromFile("Kemeja Batik.HEIC")).toBe("Kemeja batik");
    expect(nameFromFile("IMG_2041.jpg")).toBeNull();
    expect(nameFromFile("PXL_20261230_071133.jpg")).toBeNull();
    expect(
      nameFromFile("WhatsApp Image 2026-12-30 at 14.20.11.jpeg")
    ).toBeNull();
  });

  it("names the main colour", async () => {
    const { nameColor } = await import("@/lib/assistant/photo");
    expect(nameColor(10, 10, 10)).toBe("black");
    expect(nameColor(250, 250, 248)).toBe("white");
    expect(nameColor(128, 128, 130)).toBe("grey");
    expect(nameColor(200, 30, 30)).toBe("red");
    expect(nameColor(30, 60, 200)).toBe("blue");
    expect(nameColor(50, 105, 79)).toBe("green");
    expect(nameColor(110, 70, 30)).toBe("brown");
    expect(nameColor(240, 200, 40)).toBe("yellow");
  });
});

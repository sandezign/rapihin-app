import { describe, expect, it } from "vitest";
import { parsePins, sectionOf, togglePin } from "@/lib/phone-menu";

describe("phone menu (ADR-001-42)", () => {
  it("starts with Items and ignores anything that is not a place", () => {
    expect(parsePins(null)).toEqual(["items"]);
    expect(parsePins("not json")).toEqual(["items"]);
    expect(
      parsePins('["spaces","spaces","home","activity","archive"]')
    ).toEqual(["spaces", "activity"]);
    expect(parsePins("[]")).toEqual([]);
  });

  it("holds at most two places", () => {
    const two = togglePin(["items"], "spaces");
    expect(two).toEqual({ change: "added", chosen: ["items", "spaces"] });
    expect(togglePin(two.chosen, "activity")).toEqual({
      change: "full",
      chosen: ["items", "spaces"],
    });
    expect(togglePin(two.chosen, "items")).toEqual({
      change: "removed",
      chosen: ["spaces"],
    });
  });

  it("knows which place a page belongs to", () => {
    expect(sectionOf("/items/123")).toBe("items");
    expect(sectionOf("/items/archive")).toBe("archive");
    expect(sectionOf("/declutter/new")).toBe("declutter");
  });
});

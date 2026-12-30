import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import id from "@/i18n/locales/id.json";
import { translate } from "@/i18n/translate";

const placeholders = (message: string) =>
  [...message.matchAll(/\{\w+\}/gu)].map(String).sort();

describe("translations (BR-22)", () => {
  it("has the same keys in both languages", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });

  it("uses the same placeholders in both languages", () => {
    for (const key of Object.keys(id) as (keyof typeof id)[]) {
      expect(placeholders(en[key]), key).toEqual(placeholders(id[key]));
    }
  });

  it("leaves names entered by people unchanged", () => {
    expect(translate("en", "home.hello", { name: "Sari" })).toBe("Hello, Sari");
    expect(translate("id", "home.hello", { name: "Sari" })).toBe("Halo, Sari");
  });
});

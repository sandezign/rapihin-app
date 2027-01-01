import { expect, test } from "@playwright/test";
import { start } from "./helpers";

test("a new home shows one next step, not a list of choices", async ({
  page,
}) => {
  await start(page);
  await expect(
    page.getByRole("link", { name: "Buat ruangan pertama" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Catat satu barang" })
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Cari barang" })).toHaveCount(0);
});

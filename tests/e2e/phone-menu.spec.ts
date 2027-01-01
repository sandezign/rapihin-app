import { expect, test } from "@playwright/test";
import { addItem, expectNoSidewaysScroll, open, start } from "./helpers";

const SENTER = /Senter/u;
const ITEMS_URL = /\/items\?q=senter$/u;

test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, "The menu and search pill are for phones.");
});

test("the menu holds two chosen places and keeps the choice", async ({
  page,
}) => {
  await start(page);
  const menu = page.getByRole("navigation", { name: "Navigasi utama" });
  await expect(menu.getByRole("link")).toHaveText([
    "Beranda",
    "Asisten",
    "Barang",
    "Semua",
  ]);

  await menu.getByRole("link", { name: "Semua" }).click();
  await expect(page).toHaveURL("/all");
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Atur menu" }).click();
  await page.getByRole("button", { name: "Ruang di menu" }).click();
  await page.getByRole("button", { name: "Aktivitas di menu" }).click();
  await expect(page.getByText("Menu sudah penuh.")).toBeVisible();

  await page.reload();
  await expect(menu.getByRole("link")).toHaveText([
    "Beranda",
    "Asisten",
    "Barang",
    "Ruang",
    "Semua",
  ]);
});

test("the search pill finds an item, filters Items and asks Rapi", async ({
  page,
}) => {
  await start(page);
  await open(page, "/home");
  // A new home shows its next step, not a search.
  await expect(page.getByLabel("Cari di rumahmu")).toHaveCount(0);

  await addItem(page, "Senter");
  await open(page, "/all");
  const pill = page.getByRole("textbox", { name: "Cari di rumahmu" });
  await pill.fill("senter");
  await expect(page.getByRole("link", { name: SENTER })).toBeVisible();

  await pill.fill("tidak ada");
  await expect(
    page.getByText("Tidak ada yang cocok dengan “tidak ada”.")
  ).toBeVisible();

  await pill.fill("senter");
  await page.getByRole("button", { name: "Tanya Rapi: “senter”" }).click();
  await expect(page).toHaveURL("/assistant");
  await expect(page.getByText("Simulasi AI").first()).toBeVisible();
  await expect(page.getByRole("link", { name: SENTER }).last()).toBeVisible();

  await open(page, "/items");
  await page.getByRole("textbox", { name: "Cari barang" }).fill("senter");
  await expect(page).toHaveURL(ITEMS_URL);
});

import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  addItem,
  expectNoSidewaysScroll,
  open,
  saveDialog,
  start,
} from "./helpers";

const SPACES_URL = /\/spaces/u;
const LIT = /\blit\b/u;

const middleOf = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) {
    throw new Error("Nothing to point at.");
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const slot = (page: Page, name: string) =>
  page
    .locator(".slot")
    .filter({ has: page.getByRole("link", { exact: true, name }) });

/** A bedroom with a wardrobe and a desk, and one item without a place. */
const setUp = async (page: Page) => {
  await start(page);
  await addItem(page, "Paspor");
  await open(page, "/spaces");
  await page.getByRole("button", { name: "+ Kamar tidur" }).click();
  for (const name of ["Lemari", "Meja"]) {
    await page.getByRole("button", { name: "Tambah penyimpanan" }).click();
    await page.getByLabel("Nama penyimpanan").fill(name);
    await saveDialog(page);
    await expect(slot(page, name)).toBeVisible();
  }
};

test("an item is placed with a tap, dragged elsewhere, and the drag undone", async ({
  page,
}) => {
  await setUp(page);
  await page.getByRole("button", { name: "Pilih tempat untuk Paspor" }).click();
  await page
    .getByRole("button", { name: "Taruh di Kamar tidur, Lemari" })
    .click();
  await expect(page.getByText("Paspor ditaruh di Lemari")).toBeVisible();
  await expect(slot(page, "Lemari").locator("[data-item]")).toBeVisible();

  const from = await middleOf(slot(page, "Lemari").locator(".thumb"));
  const to = await middleOf(slot(page, "Meja"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 12);
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.getByText("Taruh di Meja", { exact: true })).toBeVisible();
  await page.mouse.up();
  await expect(page.getByText("Paspor ditaruh di Meja")).toBeVisible();
  await expect(slot(page, "Meja").locator("[data-item]")).toBeVisible();
  await expect(page).toHaveURL(SPACES_URL);

  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.getByText("Diurungkan.")).toBeVisible();
  await open(page, page.url());
  await expect(slot(page, "Lemari").locator("[data-item]")).toBeVisible();
});

test("a finger can hold an item and carry it to another room", async ({
  page,
}, { project }) => {
  test.skip(project.name !== "mobile", "Touch only");
  await setUp(page);
  await page.getByRole("button", { name: "Pilih tempat untuk Paspor" }).click();
  await page
    .getByRole("button", { name: "Taruh di Kamar tidur, Lemari" })
    .click();
  await expect(page.getByText("Paspor ditaruh di Lemari")).toBeVisible();
  await page.getByRole("button", { name: "Tambah ruangan" }).click();
  await page.getByLabel("Nama ruangan").fill("Dapur");
  await saveDialog(page);
  await page.getByRole("button", { name: "Kamar tidur" }).click();

  const from = await middleOf(slot(page, "Lemari").locator(".thumb"));
  const room = await middleOf(page.getByRole("button", { name: "Dapur" }));
  const session = await page.context().newCDPSession(page);
  const touch = (type: string, points: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", {
      type: type as "touchStart",
      touchPoints: points,
    });
  await touch("touchStart", [from]);
  await expect(page.locator(".ghost")).toBeVisible();
  await touch("touchMove", [room]);
  const loose = slot(page, "Di ruangan ini");
  await expect(loose).toBeVisible();
  await touch("touchMove", [await middleOf(loose)]);
  await expect(page.getByText("Taruh di Dapur", { exact: true })).toBeVisible();
  await touch("touchEnd", []);
  await expect(page.getByText("Paspor ditaruh di Dapur")).toBeVisible();
  await expect(loose.locator("[data-item]")).toBeVisible();
});

test("storage keeps the order it was arranged in", async ({ page }) => {
  await setUp(page);
  const names = page.locator(".wall .slot-name");
  await expect(names).toHaveText(["Lemari", "Meja"]);
  await page.getByRole("button", { name: "Atur urutan" }).click();
  await page.getByRole("button", { name: "Lemari", exact: true }).click();
  await expect(page.getByText("Urutan 1 dari 2")).toBeVisible();
  await page
    .getByRole("button", { name: "Pindahkan Lemari lebih akhir" })
    .click();
  await expect(page.getByText("Urutan 2 dari 2")).toBeVisible();
  await page.getByRole("button", { name: "Selesai" }).click();
  await expect(page.getByText("Urutan disimpan")).toBeVisible();
  await open(page, page.url());
  await expect(names).toHaveText(["Meja", "Lemari"]);

  await page.getByRole("button", { name: "Atur urutan" }).click();
  const from = await middleOf(page.locator(".arrange-handle").last());
  const to = await middleOf(page.locator(".arrange-tile").first());
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Selesai" }).click();
  await expect(names).toHaveText(["Lemari", "Meja"]);
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(names).toHaveText(["Meja", "Lemari"]);
});

test("a question finds the item and lights up its place", async ({ page }) => {
  await setUp(page);
  await page.getByRole("button", { name: "Pilih tempat untuk Paspor" }).click();
  await page
    .getByRole("button", { name: "Taruh di Kamar tidur, Meja" })
    .click();
  await expect(page.getByText("Paspor ditaruh di Meja")).toBeVisible();
  await page.getByLabel("Cari barang di rumah").fill("paspor di mana?");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("link", { name: "Paspor Kamar tidur › Meja" })
  ).toBeVisible();
  await expect(slot(page, "Meja")).toHaveClass(LIT);
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: "Lihat sebagai baki foto" }).click();
  await expect(page.locator(".photo-tray")).toHaveCount(2);
  await expectNoSidewaysScroll(page);
});

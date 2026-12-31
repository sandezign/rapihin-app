import { expect, test } from "@playwright/test";
import {
  addItem,
  expectNoSidewaysScroll,
  ITEM_URL,
  open,
  saveDialog,
  start,
} from "./helpers";

const PHOTO = "public/icons/icon-512.png";
const KERTAS_QUERY = /q=kertas/u;

test("set up places, add an item with a photo, find it and move it", async ({
  page,
}) => {
  await start(page);
  await page.getByRole("link", { name: "Buat ruangan pertama" }).click();
  await page.getByRole("button", { name: "+ Kamar tidur" }).click();
  await page.getByText("Kamar tidur", { exact: true }).click();
  await page.getByRole("button", { name: "+ Tambah penyimpanan" }).click();
  await page.getByLabel("Nama penyimpanan").fill("Lemari");
  await saveDialog(page);
  await page.getByRole("link", { name: "Lemari" }).click();
  await page.getByRole("button", { name: "Tambah bagian" }).click();
  await page.getByLabel("Nama bagian").fill("Laci atas");
  await saveDialog(page);
  await expect(page.getByRole("link", { name: "Laci atas" })).toBeVisible();

  await page.getByRole("link", { name: "Tambah barang" }).click();
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page.getByText("Isi nama barang dulu.")).toBeVisible();
  await page.getByLabel("Nama barang").fill("Paspor");
  await page.getByText("Kertas", { exact: true }).click();
  await page.getByRole("button", { name: "Tambah jumlah" }).click();
  await page.locator("input[type=file]").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page).toHaveURL(ITEM_URL);
  await expect(page.getByText("Barang tersimpan.")).toBeVisible();
  await expect(page.getByText("Kamar tidur › Lemari").first()).toBeVisible();
  const photo = page
    .getByRole("button", { name: "Lihat foto 1" })
    .locator("img");
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(512);

  await page.getByRole("button", { name: "Ketemu di sini" }).click();
  await expect(page.getByText("Terakhir ketemu di sini")).toBeVisible();
  await page.getByRole("button", { name: "Pindahkan" }).click();
  await page
    .getByLabel("Lokasi", { exact: true })
    .selectOption({ label: "Kamar tidur › Lemari › Laci atas" });
  await saveDialog(page);
  await expect(page.getByText("belum dicek langsung")).toBeVisible();
  await expect(
    page.getByText("Kamar tidur › Lemari → Kamar tidur › Lemari › Laci atas")
  ).toBeVisible();

  await open(page, "/items");
  await page.getByLabel("Cari barang").fill("kertas laci");
  await expect(page).toHaveURL(KERTAS_QUERY);
  await expect(page.getByRole("link", { name: "Paspor" })).toBeVisible();
  await page
    .getByLabel("Cari barang")
    .pressSequentially(" sepeda", { delay: 120 });
  await expect(page.getByLabel("Cari barang")).toHaveValue(
    "kertas laci sepeda"
  );
  await expect(page.getByText("Barang tidak ditemukan")).toBeVisible();
  await page.getByRole("link", { name: "Hapus saringan" }).click();
  await expect(page.getByLabel("Cari barang")).toHaveValue("");
  await expect(page.getByRole("link", { name: "Paspor" })).toBeVisible();
});

test("warns about a possible duplicate, then lets it through", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Charger laptop");
  await open(page, "/items/new");
  await page.getByLabel("Nama barang").fill("charger laptop");
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page.getByText("Mungkin sudah tercatat")).toBeVisible();
  await page.getByRole("button", { name: "Barang berbeda, simpan" }).click();
  await expect(page).toHaveURL(ITEM_URL);
  await open(page, "/items");
  await expect(page.getByText("2 barang")).toBeVisible();
});

test("adds to the quantity when a duplicate is the same item", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Baterai");
  await open(page, "/items/new");
  await page.getByLabel("Nama barang").fill("baterai");
  await page.getByLabel("Jumlah", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await page
    .getByRole("button", { name: "Tambah ke Baterai, jadi ×5" })
    .click();
  await expect(page).toHaveURL(ITEM_URL);
  await expect(page.getByText("Jumlah 1 menjadi 5")).toBeVisible();
  await open(page, "/items");
  await expect(page.getByText("1 barang")).toBeVisible();
  await page.getByRole("link", { name: "Tampilan daftar" }).click();
  await expect(page.getByRole("link", { name: "Tampilan foto" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Baterai" })).toBeVisible();
});

test("a stale edit shows the newer values instead of overwriting", async ({
  context,
  page,
}) => {
  await start(page);
  await addItem(page, "Mesin jahit");
  const url = `${new URL(page.url()).pathname}/edit`;
  const stale = await context.newPage();
  await open(stale, url);
  await open(page, url);
  await page.getByLabel("Jumlah", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Jumlah 1 menjadi 3")).toBeVisible();

  await stale.getByLabel("Jumlah", { exact: true }).fill("9");
  await stale.getByRole("button", { name: "Simpan" }).click();
  await expect(stale.getByRole("alert")).toContainText("Anggota lain");
  await expect(stale.getByLabel("Jumlah", { exact: true })).toHaveValue("3");
});

test("another household cannot open an item or its photo", async ({
  browser,
  page,
}) => {
  await start(page);
  await addItem(page, "Album foto");
  await page.locator("input[type=file]").setInputFiles(PHOTO);
  const image = page
    .getByRole("button", { name: "Lihat foto 1" })
    .locator("img");
  const photoUrl = (await image.getAttribute("src")) ?? "";
  const itemPath = new URL(page.url()).pathname;
  expect((await page.request.get(photoUrl)).status()).toBe(200);

  const other = await (await browser.newContext()).newPage();
  expect((await other.request.get(photoUrl)).status()).toBe(404);
  await start(other);
  expect((await other.request.get(photoUrl)).status()).toBe(404);
  await other.goto(itemPath);
  await expect(other.getByText("Halaman tidak ditemukan")).toBeVisible();
  await expect(other.getByText("Album foto")).toHaveCount(0);
});

test("a photo can be removed, and an unreadable file is refused", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Kamera");
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "rusak.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a photo"),
  });
  await expect(page.getByRole("alert")).toContainText("tidak bisa dibaca");
  await input.setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Lihat foto 1" }).click();
  await page.getByRole("button", { name: "Hapus foto" }).click();
  await page.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByText("Foto dihapus")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lihat foto 1" })).toHaveCount(
    0
  );
});

test("deleting a room keeps its items and says so", async ({ page }) => {
  await start(page);
  await open(page, "/spaces");
  await page.getByRole("button", { name: "+ Dapur" }).click();
  await page.getByText("Dapur", { exact: true }).click();
  await page.getByRole("link", { name: "Buka Dapur" }).click();
  await page.getByRole("link", { name: "Tambah barang" }).click();
  await page.getByLabel("Nama barang").fill("Panci");
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page.getByText("Dapur", { exact: true }).first()).toBeVisible();

  await open(page, "/spaces");
  await page.getByText("Dapur", { exact: true }).click();
  await page.getByRole("link", { name: "Buka Dapur" }).click();
  await page.getByRole("button", { name: "Hapus tempat" }).click();
  await expect(page.getByText("Barangnya tetap tercatat")).toBeVisible();
  await page.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page).toHaveURL("/spaces");
  await page.getByRole("link", { name: "Belum punya tempat" }).click();
  await expect(page.getByRole("link", { name: "Panci" })).toBeVisible();
});

test("long names never cause sideways scrolling", async ({ page }) => {
  await start(page);
  await addItem(
    page,
    "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(2)
  );
  await expectNoSidewaysScroll(page);
  for (const path of [
    "/home",
    "/items",
    `${new URL(page.url()).pathname}/edit`,
  ]) {
    await open(page, path);
    await expectNoSidewaysScroll(page);
  }
});

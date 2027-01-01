import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  addItem,
  expectNoSidewaysScroll,
  ITEM_URL,
  open,
  saveDialog,
  start,
} from "./helpers";

const SESSION_URL = /\/declutter\/[0-9a-f-]{36}/u;

const addPapers = async (page: Page, names: string[]) => {
  for (const name of names) {
    await open(page, "/items/new?category=papers");
    await page.getByLabel("Nama barang").fill(name);
    await page.getByRole("button", { name: "Simpan barang" }).click();
    await expect(page).toHaveURL(ITEM_URL);
  }
};

/** Opens the path a decision belongs to, unless it is "keep", and picks it. */
const pick = async (page: Page, decision: string, path?: string) => {
  const group = page.getByRole("group", { name: "Keputusanmu" });
  if (path) {
    await group.getByRole("button", { name: path }).click();
  }
  await group.getByText(decision, { exact: true }).click();
};

const choose = async (page: Page, decision: string, path?: string) => {
  await pick(page, decision, path);
  await page.getByRole("button", { name: "Simpan & lanjut" }).click();
};

const beginSession = async (page: Page) => {
  await open(page, "/declutter");
  await page.getByRole("link", { name: "Mulai Kertas" }).click();
  await page.getByRole("button", { name: "Mulai sesi" }).click();
  await expect(page).toHaveURL(SESSION_URL);
};

const reviewed = (page: Page) =>
  page.getByRole("listitem").filter({ hasText: "Kertas" });

test("tidy a category, release an item, archive it and bring it back", async ({
  page,
}) => {
  await start(page);
  await addPapers(page, ["Majalah lama", "Ijazah", "Brosur"]);
  await beginSession(page);

  // Newest first: Brosur, Ijazah, Majalah lama.
  await expect(page.getByRole("heading", { name: "Brosur" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Pilih keputusan dulu" })
  ).toBeDisabled();
  await page.getByRole("button", { name: "Minggu ini" }).click();
  await page.getByRole("button", { name: "Membuatku senang" }).click();
  await expect(page.getByText("layak dapat tempat")).toBeVisible();
  await page.getByRole("button", { name: "Lewati" }).click();
  await expect(page.getByRole("heading", { name: "Ijazah" })).toBeVisible();
  await choose(page, "Simpan");
  await expect(page.getByText("1 dari 3 diputuskan")).toBeVisible();
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.getByText("0 dari 3 diputuskan")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ijazah" })).toBeVisible();
  await choose(page, "Simpan");
  await expect(page.getByText("1 dari 3 diputuskan")).toBeVisible();

  await page.getByRole("button", { name: "Jeda" }).click();
  await expect(page).toHaveURL("/declutter");
  await page.getByRole("button", { name: "Lanjutkan sesi" }).click();
  await page.getByRole("button", { name: "Lewati" }).click();
  await expect(
    page.getByRole("heading", { name: "Majalah lama" })
  ).toBeVisible();
  await choose(page, "Daur ulang", "Lepaskan");
  await expect(page.getByText("1 barang dilewati")).toBeVisible();
  await page.getByRole("button", { name: "Selesaikan sesi" }).click();
  await expect(page.getByText("Sesi selesai")).toBeVisible();

  // The skipped item keeps the category unfinished.
  await page.getByRole("link", { name: "Kembali ke peta KonMari" }).click();
  await expect(reviewed(page)).toContainText("2 dari 3 ditinjau");

  await open(page, "/home");
  await expect(page.getByText("Majalah lama siap dilepas")).toBeVisible();
  await page.getByRole("link", { name: "Majalah lama siap dilepas" }).click();
  await page.getByRole("button", { name: "Sudah keluar" }).click();
  // A tap is not enough to release; holding is.
  const hold = page.getByRole("button", { name: "Tahan: sudah keluar" });
  await hold.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Majalah lama diarsipkan.")).toHaveCount(0);
  await hold.press("Enter", { delay: 1500 });
  await expect(page.getByText("Majalah lama diarsipkan.")).toBeVisible();
  await expect(page.getByText("Semua beres")).toBeVisible();

  await open(page, "/items");
  await expect(page.getByText("2 barang")).toBeVisible();
  await expect(page.getByRole("link", { name: "Majalah lama" })).toHaveCount(0);
  await page.getByRole("link", { name: "Arsip" }).click();
  await page.getByRole("button", { name: "Pulihkan" }).click();
  await expect(page.getByText("Arsip masih kosong")).toBeVisible();
  await open(page, "/declutter");
  await expect(reviewed(page)).toContainText("1 dari 3 ditinjau");
});

test("a release can be cancelled, and blocks editing until then", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Sepatu");
  const path = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Putuskan" }).click();
  await saveDialog(page);
  await expect(page.getByText("Pilih satu keputusan dulu.")).toBeVisible();
  await pick(page, "Donasi", "Lepaskan");
  await expect(page.getByText("perlu persetujuan Admin")).toBeVisible();
  await saveDialog(page);
  await expect(page.getByText("Konfirmasi setelah barang")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah" })).toHaveCount(0);
  await open(page, `${path}/edit`);
  await expect(page).toHaveURL(path);

  await page.getByRole("button", { name: "Batal lepas" }).click();
  await expect(page.getByText("Sepatu kembali aktif.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah" })).toBeVisible();
  await expect(page.getByText("Batal dilepas")).toBeVisible();
});

test("a screen reader can confirm a release without holding", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Payung");
  await page.getByRole("button", { name: "Putuskan" }).click();
  await pick(page, "Donasi", "Lepaskan");
  await saveDialog(page);
  await page.getByRole("button", { name: "Sudah keluar" }).click();
  // The button keeps its size while held, so a finger cannot slide off it.
  const hold = page.getByRole("button", { name: "Tahan: sudah keluar" });
  await hold.hover();
  const idle = await hold.boundingBox();
  await page.mouse.down();
  const holding = page.getByRole("button", { name: "Terus tahan" });
  await expect(holding).toBeVisible();
  expect((await holding.boundingBox())?.width).toBe(idle?.width);
  await page.mouse.up();

  // Assistive technology sends a click with no pointer or key press.
  await hold.dispatchEvent("click");
  await expect(page.getByText("Payung diarsipkan.")).toBeVisible();
});

test("review later needs a valid date and shows up in Activity", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Raket");
  await page.getByRole("button", { name: "Putuskan" }).click();
  await pick(page, "Tinjau nanti", "Tindak lanjuti");
  const date = page.getByLabel("Tinjau lagi pada");
  await date.fill("2020-01-01");
  await saveDialog(page);
  await expect(page.getByText("Pilih tanggal mulai besok")).toBeVisible();
  await date.fill("");
  await saveDialog(page);
  await expect(page.getByText("Pilih tanggal mulai besok")).toBeVisible();
  const soon = new Date(Date.now() + 10 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  await date.fill(soon);
  await saveDialog(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await open(page, "/activity");
  await expect(
    page.getByRole("heading", { name: "Tinjau nanti" })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Raket" })).toBeVisible();

  const due = await page.getByRole("link", { name: "Raket" }).textContent();
  await page.getByRole("button", { name: "Tunda 7 hari" }).click();
  await expect(page.getByText("ditunda 7 hari")).toBeVisible();
  await expect(page.getByRole("link", { name: "Raket" })).not.toHaveText(
    due ?? ""
  );
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.getByRole("link", { name: "Raket" })).toHaveText(due ?? "");
});

test("part of a group can be split off and decided separately", async ({
  page,
}) => {
  await start(page);
  await open(page, "/items/new?category=papers");
  await page.getByLabel("Nama barang").fill("Buku tulis");
  await page.getByLabel("Jumlah", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page).toHaveURL(ITEM_URL);
  await beginSession(page);
  await page.getByRole("button", { name: "Hanya sebagian? Pisahkan" }).click();
  await page.getByLabel("Jumlah yang dipisahkan").fill("5");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Pisahkan" })
    .click();
  await expect(page.getByText("Isi angka dari 1 sampai 4.")).toBeVisible();
  await page.getByLabel("Jumlah yang dipisahkan").fill("2");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Pisahkan" })
    .click();
  await expect(page.getByText("0 dari 2 diputuskan")).toBeVisible();
  await expect(page.getByText("×3")).toBeVisible();
  await choose(page, "Simpan");
  await expect(page.getByText("×2")).toBeVisible();
  await choose(page, "Donasi", "Lepaskan");
  await expect(
    page.getByRole("button", { name: "Selesaikan sesi" })
  ).toBeVisible();
});

test("an item recorded during a session joins it", async ({ page }) => {
  await start(page);
  await addPapers(page, ["Kuitansi"]);
  await beginSession(page);
  await page.getByRole("link", { name: "Tambah barang ke sesi ini" }).click();
  await page.getByLabel("Nama barang").fill("Surat garansi");
  await page.getByRole("button", { name: "Simpan barang" }).click();
  await expect(page).toHaveURL(SESSION_URL);
  await expect(page.getByText("0 dari 2 diputuskan")).toBeVisible();
});

test("another household cannot open a session", async ({ browser, page }) => {
  await start(page);
  await addPapers(page, ["Rapor"]);
  await beginSession(page);
  const path = new URL(page.url()).pathname;
  const other = await (await browser.newContext()).newPage();
  await start(other);
  await other.goto(path);
  await expect(other.getByText("Halaman tidak ditemukan")).toBeVisible();
  await expect(other.getByText("Rapor")).toHaveCount(0);
});

test("declutter screens never scroll sideways", async ({ page }) => {
  await start(page);
  const long = "Pneumonoultramicroscopicsilicovolcanoconiosis";
  await addPapers(page, [long]);
  await open(page, "/declutter/new?category=papers");
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Mulai sesi" }).click();
  await expect(page).toHaveURL(SESSION_URL);
  await expectNoSidewaysScroll(page);
  await choose(page, "Donasi", "Lepaskan");
  await page.getByRole("button", { name: "Selesaikan sesi" }).click();
  await expect(page.getByText("Sesi selesai")).toBeVisible();
  await expectNoSidewaysScroll(page);
  for (const path of ["/home", "/declutter", "/activity", "/items/archive"]) {
    await open(page, path);
    await expectNoSidewaysScroll(page);
  }
});

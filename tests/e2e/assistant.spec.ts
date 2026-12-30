import { expect, test } from "@playwright/test";
import { addItem, open, start } from "./helpers";

const PASPOR = /Paspor/u;
const BOOKS_FILTER = /category=books/u;
const BUKU = /Buku/u;

test("ask where an item is, then move it after confirming", async ({
  page,
}) => {
  await start(page);
  await open(page, "/spaces");
  await page.getByRole("button", { name: "+ Kamar tidur" }).click();
  await addItem(page, "Paspor");

  await open(page, "/assistant");
  await expect(page.getByText("Simulasi AI").first()).toBeVisible();
  await page.getByRole("button", { name: "Paspor di mana?" }).click();
  await expect(page.getByText("Ini yang kutemukan:")).toBeVisible();
  await expect(page.getByRole("link", { name: PASPOR })).toBeVisible();

  await page
    .getByLabel("Pesan untuk asisten")
    .fill("Pindahkan paspor ke kamar tidur");
  await page.getByRole("button", { name: "Kirim" }).click();
  await expect(
    page.getByText("Tidak ada yang berubah sebelum kamu konfirmasi.").last()
  ).toBeVisible();
  await page.getByRole("button", { name: "Pindahkan" }).click();
  await expect(
    page.getByText("Sudah dipindahkan.", { exact: false })
  ).toBeVisible();
});

test("a drafted item opens the form filled in, with a category suggestion", async ({
  page,
}) => {
  await start(page);
  await open(page, "/assistant");
  await page.getByRole("button", { name: "Tambah 3 kaos ke kamar" }).click();
  await page.getByRole("link", { name: "Periksa dan simpan" }).click();
  await expect(page.getByLabel("Nama barang")).toHaveValue("kaos");
  await expect(page.getByRole("textbox", { name: "Jumlah" })).toHaveValue("3");
  await expect(page.getByRole("radio", { name: "Pakaian" })).toBeChecked();

  // A blank form suggests a category from the name while none is chosen.
  await open(page, "/items/new");
  await page.getByLabel("Nama barang").fill("Novel lama");
  await expect(page.getByText("Saran kategori: Buku")).toBeVisible();
  await page.getByRole("button", { name: "Pakai", exact: true }).click();
  await expect(page.getByText("Saran kategori: Buku")).toBeHidden();
});

test("plain-language search turns a sentence into filters", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Kamus");
  await open(page, "/items");
  const search = page.getByLabel("Cari barang");
  await search.fill("semua buku");
  await search.press("Enter");
  await expect(page).toHaveURL(BOOKS_FILTER);
  await expect(page.getByRole("button", { name: BUKU })).toBeVisible();
});

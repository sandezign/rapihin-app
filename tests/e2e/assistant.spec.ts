import { expect, test } from "@playwright/test";
import { addItem, open, start } from "./helpers";

const SELIMUT = /Selimut tebal/u;

// Tests run without a Claude API key, so the assistant gives labelled sample
// answers (D-46). Its behaviour with Claude is covered by the integration tests.
test("without a Claude key the assistant gives labelled sample answers", async ({
  page,
}) => {
  await start(page);
  await addItem(page, "Selimut tebal");

  await open(page, "/assistant");
  // The first visit introduces Rapi.
  await page.getByRole("button", { name: "Halo, Rapi" }).click();
  const message = page.getByLabel("Pesan untuk asisten");
  await message.fill("Di mana selimut?");
  await page.getByRole("button", { name: "Kirim" }).click();
  await expect(page.getByText("Simulasi AI").first()).toBeVisible();
  await expect(page.getByRole("link", { name: SELIMUT })).toBeVisible();

  await message.fill("Donasikan selimut tebal");
  await page.getByRole("button", { name: "Kirim" }).click();
  await page.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(page.getByText("Tersimpan.").first()).toBeVisible();
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.getByText("Diurungkan.")).toBeVisible();

  await open(page, "/items?q=di%20mana%20selimut");
  await page.getByRole("button", { name: "Tanya asisten" }).click();
  await expect(
    page.getByRole("heading", { name: "Hasil untuk pertanyaanmu" })
  ).toBeVisible();

  await open(page, "/items/new");
  await page.getByLabel("Nama barang").fill("Paspor");
  await page.getByRole("button", { name: "Sarankan kategori" }).click();
  await expect(page.getByText("Saran: Kertas")).toBeVisible();
  await page.getByRole("button", { name: "Pakai" }).click();
  await expect(page.getByRole("radio", { name: "Kertas" })).toBeChecked();
});

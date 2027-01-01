import { expect, test } from "@playwright/test";
import { addItem, open, start } from "./helpers";

const JOIN_LINK = /\/join\/[\w-]{43}$/u;

test("an Admin invites a member who joins with the link once", async ({
  browser,
  isMobile,
  page,
}) => {
  await start(page);
  await addItem(page, "Rahasia Sari");
  await page.getByRole("link", { name: "Ubah" }).click();
  await page.getByRole("radio", { name: "Milikku" }).check();
  await page.getByRole("button", { name: "Simpan" }).click();
  await open(page, "/settings");
  // "Member" is already chosen.
  await page.getByRole("button", { name: "Buat tautan undangan" }).click();
  const link = await page.getByLabel("Tautan undangan").inputValue();
  expect(link).toMatch(JOIN_LINK);

  const guest = await browser.newContext(
    isMobile
      ? { hasTouch: true, isMobile: true, viewport: page.viewportSize() }
      : {}
  );
  const other = await guest.newPage();
  await open(other, link);
  await expect(
    other.getByRole("heading", { name: "Gabung ke Rumah Sari" })
  ).toBeVisible();
  await other.getByRole("link", { name: "Masuk untuk bergabung" }).click();
  const form = other.getByTestId("dev-sign-in");
  await form
    .getByLabel("Email")
    .fill(`dimas-${crypto.randomUUID()}@example.test`);
  await form.getByLabel("Password").fill("local-test-password");
  await form.getByRole("button").click();
  await expect(other).toHaveURL(JOIN_LINK);
  await other.getByRole("button", { name: "Gabung ke Ruang Keluarga" }).click();
  await expect(other).toHaveURL("/home");

  // Another member's personal item is found by no search (D-08).
  if (isMobile) {
    await open(other, "/all");
    await other
      .getByRole("textbox", { name: "Cari di rumahmu" })
      .fill("Rahasia");
    await expect(
      other.getByText("Tidak ada yang cocok dengan “Rahasia”.")
    ).toBeVisible();
  }

  // The link cannot be used a second time.
  const third = await (await browser.newContext()).newPage();
  await open(third, link);
  await expect(
    third.getByRole("heading", { name: "Tautan ini tidak bisa dipakai" })
  ).toBeVisible();
  await third.context().close();
  await guest.close();
});

test("reminder settings save and are kept", async ({ page }) => {
  await start(page);
  await open(page, "/settings");
  await page.getByLabel("Cek rumah").selectOption({ label: "Setiap minggu" });
  await expect(page.getByText("Pengaturan pengingat disimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Cek rumah")).toHaveValue("7");
});

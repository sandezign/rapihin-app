import { expect, test } from "@playwright/test";
import { addItem, open, start } from "./helpers";

// Tests run without a Claude API key, so the assistant must switch itself off
// cleanly. Its behavior with Claude is covered by the integration tests.
test("without a Claude key the assistant says so and offers nothing", async ({
  page,
}) => {
  await start(page);
  await open(page, "/assistant");
  await expect(
    page.getByRole("heading", { name: "Asisten belum disiapkan di sini" })
  ).toBeVisible();

  await addItem(page, "Selimut tebal");
  await open(page, "/items?q=di%20mana%20selimut");
  await expect(page.getByRole("button", { name: "Tanya Claude" })).toHaveCount(
    0
  );
  await open(page, "/items/new");
  await expect(
    page.getByRole("button", { name: "Sarankan kategori" })
  ).toHaveCount(0);
});

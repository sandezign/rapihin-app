import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

/** Opens a page and waits until its buttons respond. */
export const open = async (page: Page, path: string) => {
  const response = await page.goto(path);
  await page.locator("html[data-hydrated=true]").waitFor();
  return response;
};

export const signUp = async (page: Page) => {
  await open(page, "/auth");
  const form = page.getByTestId("dev-sign-in");
  await form
    .getByLabel("Email")
    .fill(`sari-${crypto.randomUUID()}@example.test`);
  await form.getByLabel("Password").fill("local-test-password");
  await form.getByRole("button").click();
  await expect(page).toHaveURL("/onboarding/family");
};

export const createFamily = async (page: Page, name: string) => {
  await page.getByLabel("Nama Ruang Keluarga").fill(name);
  await page.getByRole("button", { name: "Buat Ruang Keluarga" }).click();
  await expect(page).toHaveURL("/home");
};

export const expectNoSidewaysScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

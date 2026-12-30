import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

/** Opens a page and waits until its buttons respond. */
const open = async (page: Page, path: string) => {
  const response = await page.goto(path);
  await page.locator("html[data-hydrated=true]").waitFor();
  return response;
};

const signUp = async (page: Page) => {
  await open(page, "/auth");
  const form = page.getByTestId("dev-sign-in");
  await form
    .getByLabel("Email")
    .fill(`sari-${crypto.randomUUID()}@example.test`);
  await form.getByLabel("Password").fill("local-test-password");
  await form.getByRole("button").click();
  await expect(page).toHaveURL("/onboarding/family");
};

const createFamily = async (page: Page, name: string) => {
  await page.getByLabel("Nama Ruang Keluarga").fill(name);
  await page.getByRole("button", { name: "Buat Ruang Keluarga" }).click();
  await expect(page).toHaveURL("/home");
};

const expectNoSidewaysScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

test("visitor sees Indonesian first and can switch to English", async ({
  page,
}) => {
  await open(page, "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(
    page.getByRole("heading", { name: "Beri ruang untuk yang penting." })
  ).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(
    page.getByRole("heading", { name: "Make space for what matters." })
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("signed-out visitors are sent to sign-in", async ({ page }) => {
  for (const path of ["/home", "/items", "/settings", "/onboarding/family"]) {
    await open(page, path);
    await expect(page).toHaveURL("/auth");
  }
});

test("new member creates a Family Space, renames it and signs out", async ({
  page,
}) => {
  await signUp(page);
  await page.getByRole("button", { name: "Buat Ruang Keluarga" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Isi nama Ruang Keluarga dulu."
  );
  await createFamily(page, "Rumah Sari");
  await expect(page.getByText("Rumah Sari")).toBeVisible();

  await open(page, "/settings");
  await page.getByRole("button", { name: "Ganti nama" }).click();
  const dialog = page.getByRole("dialog", { name: "Ganti nama" });
  await dialog.getByLabel("Nama Ruang Keluarga").fill("Rumah Kita");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Rumah Kita")).toBeVisible();

  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(page.getByText("Rumah Kita")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await open(page, "/home");
  await expect(page).toHaveURL("/auth");
});

test("a second tab cannot silently overwrite a newer name", async ({
  context,
  page,
}) => {
  await signUp(page);
  await createFamily(page, "Rumah Awal");
  await open(page, "/settings");
  const stale = await context.newPage();
  await open(stale, "/settings");
  await stale.getByRole("button", { name: "Ganti nama" }).click();

  await page.getByRole("button", { name: "Ganti nama" }).click();
  await page.getByLabel("Nama Ruang Keluarga").fill("Rumah Baru");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Rumah Baru")).toBeVisible();

  await stale.getByLabel("Nama Ruang Keluarga").fill("Rumah Lama");
  await stale.getByRole("button", { name: "Simpan" }).click();
  await expect(stale.getByRole("alert")).toContainText("Anggota lain");
  await page.reload();
  await expect(page.getByText("Rumah Baru")).toBeVisible();
});

test("a write is refused without a session or from another site", async ({
  page,
  playwright,
}) => {
  await signUp(page);
  await createFamily(page, "Rumah Aman");
  await open(page, "/settings");
  await page.getByRole("button", { name: "Ganti nama" }).click();
  const sent = page.waitForRequest(
    (candidate) =>
      candidate.method() === "POST" && candidate.url().includes("_serverFn")
  );
  await page.getByLabel("Nama Ruang Keluarga").fill("Rumah Aman 2");
  await page.getByRole("button", { name: "Simpan" }).click();
  const request = await sent;
  await expect(page.getByText("Rumah Aman 2")).toBeVisible();

  const headers = await request.allHeaders();
  const replay = async (changes: Record<string, string>) => {
    const client = await playwright.request.newContext();
    const kept = Object.entries({ ...headers, ...changes }).filter(
      ([name, value]) =>
        value && !name.startsWith(":") && name !== "content-length"
    );
    return client.post(request.url(), {
      headers: Object.fromEntries(kept),
      data: request.postDataBuffer() ?? undefined,
    });
  };

  const signedOut = await replay({ cookie: "" });
  expect(await signedOut.text()).toContain("forbidden");
  const crossSite = await replay({
    origin: "https://evil.example",
    referer: "https://evil.example/",
    "sec-fetch-site": "cross-site",
  });
  expect(crossSite.status()).toBe(403);
  // Control: the same request unchanged reaches the app and is only stale.
  expect(await (await replay({})).text()).toContain("version_conflict");
});

test("every screen fits the viewport and has one main heading", async ({
  page,
}) => {
  await signUp(page);
  await createFamily(page, "Rumah Dengan Nama Yang Cukup Panjang Untuk Diuji");
  const paths = [
    "/home",
    "/items",
    "/assistant",
    "/spaces",
    "/activity",
    "/settings",
  ];
  for (const path of paths) {
    await open(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole("navigation", { name: "Navigasi utama" })
    ).toHaveCount(1);
    await expectNoSidewaysScroll(page);
  }
});

test("unknown pages show a way back", async ({ page }) => {
  const response = await open(page, "/tidak-ada");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Halaman tidak ditemukan" })
  ).toBeVisible();
});

test("a lost connection shows an error that can be retried", async ({
  page,
}) => {
  await open(page, "/");
  await page.route("**/_serverFn/**", (route) => route.abort());
  await page.getByRole("link", { name: "Mulai" }).click();
  await expect(
    page.getByRole("heading", { name: "Gagal memuat data" })
  ).toBeVisible();
  await page.unroute("**/_serverFn/**");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(
    page.getByRole("heading", { name: "Masuk ke Rapihin" })
  ).toBeVisible();
});

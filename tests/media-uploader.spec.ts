import { expect, test, type Page } from "@playwright/test";

const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

async function openUploader(page: Page) {
  await page.context().addCookies([{ name: "albeli_admin_dev", value: "true", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/admin/page-builder");
  await page.getByRole("button", { name: "Edit", exact: true }).first().click({ force: true });
  await expect(page.getByRole("button", { name: "Choose file" }).first()).toBeVisible();
}

async function mockMediaApi(page: Page) {
  await page.route("**/api/media/sign", (route) => route.fulfill({ json: { path: "media/test/source.webp", token: "test-token", bucket: "media" } }));
  await page.route("**/storage/v1/object/upload/sign/**", (route) => route.fulfill({ status: 200, json: { Key: "media/test/source.webp" } }));
  await page.route("**/api/media/complete", (route) => route.fulfill({ json: { asset: { id: "asset-test", url: "/images/hero-1.jpg", filename: "test.webp", usage_count: 0 } } }));
}

test("choose-file upload displays a preview", async ({ page }) => {
  await mockMediaApi(page);
  await openUploader(page);
  await page.locator('input[type="file"]').first().setInputFiles({ name: "test.png", mimeType: "image/png", buffer: pngBytes });
  await expect(page.locator('img[alt="Slide photo 1"]').first()).toBeVisible();
});

test("pasting an image into the focused uploader uploads it", async ({ page }) => {
  await mockMediaApi(page);
  await openUploader(page);
  await page.locator('[aria-label*="drop, paste"]').first().evaluate((element, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes as number[])], "pasted.png", { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, clipboardData: data }));
  }, [...pngBytes]);
  await expect(page.locator('img[alt="Slide photo 1"]').first()).toBeVisible();
});

test("media library delete removes an unused asset", async ({ page }) => {
  await page.route("**/api/media?q=*", (route) => route.fulfill({ json: { assets: [{ id: "asset-1", url: "/images/hero-1.jpg", filename: "hero.jpg", alt: "Hero", usage_count: 0 }] } }));
  await page.route("**/api/media?id=asset-1", (route) => route.fulfill({ json: { success: true, id: "asset-1" } }));
  await openUploader(page);
  await page.getByRole("button", { name: "Media library" }).first().click();
  await expect(page.getByText("hero.jpg")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Delete hero.jpg" }).click();
  await expect(page.getByText("hero.jpg")).not.toBeVisible();
});

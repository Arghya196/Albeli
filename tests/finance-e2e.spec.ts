import { test, expect } from "@playwright/test";

test.describe("Finance & Inventory Module", () => {
  test("unauthenticated API calls to finance endpoints return 401", async ({ request }) => {
    for (const ep of [
      "/api/finance/overview",
      "/api/finance/sales",
      "/api/finance/inventory",
      "/api/finance/expenses",
      "/api/finance/reports",
    ]) {
      const res = await request.get(ep);
      expect(res.status()).toBe(401);
    }
  });

  test("unauthenticated navigation to /admin/finance redirects to login", async ({ page }) => {
    await page.goto("/admin/finance");
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("owner session can open Finance Overview, Sales, Inventory, Expenses, Reports", async ({ page }) => {
    await page.context().addCookies([
      { name: "albeli_admin_dev", value: "true", domain: "127.0.0.1", path: "/" },
      { name: "albeli_admin_dev", value: "true", domain: "localhost", path: "/" },
    ]);

    for (const route of [
      "/admin/finance",
      "/admin/finance/sales",
      "/admin/finance/inventory",
      "/admin/finance/expenses",
      "/admin/finance/reports",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(route.replace("/", "\\/")));
      await expect(page.locator("h1")).toBeVisible();
    }
  });
});

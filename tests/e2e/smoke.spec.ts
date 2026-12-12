import { expect, test } from "@playwright/test";

test("home page shows the Eureka! name", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Eureka!/);
  await expect(page.getByRole("heading", { level: 1, name: "Eureka!" })).toBeVisible();
});

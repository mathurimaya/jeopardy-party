import { expect, test } from "@playwright/test";

test("sign-in page asks only for an email: no password anywhere", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page).toHaveTitle(/Sign in/);
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.locator("input:not([type=hidden])")).toHaveCount(1);
  await expect(page.getByText(/password/i)).toHaveText(/No password needed/);
});

test("signed-out visitors to My Games are sent to sign-in", async ({ page }) => {
  for (const path of ["/games", "/games/some-game", "/games/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("an unapproved email gets the same neutral message", async ({ page }) => {
  // .invalid is never a real mailbox, and is never on the approved list.
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("e2e-not-approved@example.invalid");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText("If that address belongs to an approved host");
});

test("an expired link shows a friendly error with a way to retry", async ({ page }) => {
  await page.goto("/auth/callback?token_hash=not-a-real-token&type=email");
  await expect(page).toHaveURL(/\/sign-in\?error=link$/);
  await expect(page.getByRole("alert").filter({ hasText: "expired" })).toContainText("expired or was already used");
  await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
});

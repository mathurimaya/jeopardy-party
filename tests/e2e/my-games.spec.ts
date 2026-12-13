import { expect, test } from "@playwright/test";

// A game page shows answers, so it must never render for a signed-out visitor,
// whatever the id looks like. The signed-in flow (create a game, see it listed,
// open it) needs a signed-in test account and is checked by hand for now.

test("signed-out visitors never see a game page, for any id", async ({ page }) => {
  for (const id of ["5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "not-a-uuid"]) {
    const response = await page.goto(`/games/${id}`);
    await expect(page).toHaveURL(/\/sign-in$/);
    expect(await response?.text()).not.toContain("Answer:");
  }
});

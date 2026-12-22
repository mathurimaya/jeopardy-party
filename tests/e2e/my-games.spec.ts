import { expect, test } from "@playwright/test";
import { assertTestProjectOnly } from "./test-project";

// A game page shows answers, so it must never render for a signed-out visitor,
// whatever the id looks like. The signed-in duplicate and delete flow further
// down writes to a database, so it is opt-in: see the top of player-flow.spec.ts.
// Set E2E_PLAYER_FLOW=1 and the two variables named there; it runs in the
// desktop project. A passing run deletes the games it creates; a failed one
// leaves them in the test project.

test("signed-out visitors never see a game page, for any id", async ({ page }) => {
  for (const id of ["5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "not-a-uuid"]) {
    const response = await page.goto(`/games/${id}`);
    await expect(page).toHaveURL(/\/sign-in$/);
    expect(await response?.text()).not.toContain("Answer:");
  }
});

const storageStatePath = process.env.E2E_HOST_STORAGE_STATE;
const testSupabaseUrl = process.env.E2E_SUPABASE_URL;
const enabled = process.env.E2E_PLAYER_FLOW === "1" && !!storageStatePath && !!testSupabaseUrl;

// A trace would save the host's session.
test.use({ trace: "off" });

test.describe("signed-in host", () => {
  test.skip(!enabled, "Writes to a database: see the top of player-flow.spec.ts for how to opt in.");
  // A retry would create more games.
  test.describe.configure({ retries: 0 });

  test("duplicates a game, then deletes it only once confirmed", async ({ browser, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "One game per run.");
    assertTestProjectOnly(storageStatePath!, testSupabaseUrl!);

    const context = await browser.newContext({ baseURL, storageState: storageStatePath });
    let signedIn = false;
    try {
      const page = await context.newPage();
      await page.goto("/games/new");
      await expect(page, "The saved host sign-in was not accepted.").toHaveURL(/\/games\/new$/);
      signedIn = true;
      const title = `E2E copy run ${Date.now().toString(36)}`;
      await page.getByLabel("Game name").fill(title);
      await page.getByLabel("Date", { exact: true }).fill(new Date().toISOString().slice(0, 10));
      await page.getByLabel("1 round").check();
      await page.getByRole("button", { name: "Create game" }).click();
      // New games open on the game page (board editor). TODO(W116 hand-back): the old read-only board DOM below is gone; rewrite these reads against the editor.
      await page.waitForURL(/\/games\/[\w-]+$/);
      const board = page.locator("article");
      await expect(board).not.toHaveCount(0);
      const original = await board.allInnerTexts();

      const list = page.getByRole("list", { name: "Your games" });
      const copy = `${title} (copy)`;
      await page.goto("/games");
      await page.getByRole("button", { name: `Duplicate ${title}`, exact: true }).click();
      await list.getByRole("link", { name: copy }).click();
      await expect(page.getByRole("heading", { level: 1, name: copy })).toBeVisible();
      await expect(board).toHaveText(original, { useInnerText: true });

      await page.goto("/games");
      // Cancelling the confirmation leaves the game.
      const asked: string[] = [];
      page.once("dialog", (dialog) => {
        asked.push(dialog.message());
        void dialog.dismiss();
      });
      await page.getByRole("button", { name: `Delete ${copy}`, exact: true }).click();
      await expect.poll(() => asked).toEqual([expect.stringContaining(copy)]);
      await page.reload();
      await expect(list.getByRole("link", { name: copy })).toBeVisible();

      for (const name of [copy, title]) {
        page.once("dialog", (dialog) => void dialog.accept());
        await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
        await expect(page.getByRole("button", { name: `Delete ${name}`, exact: true })).toHaveCount(0);
      }
    } finally {
      // Sign-ins rotate as they are used, so keep the newest one for the next run.
      if (signedIn) await context.storageState({ path: storageStatePath });
      await context.close();
    }
  });
});

/**
 * One whole game from a player's phone, with a second context driving the host
 * control panel.
 *
 * THIS SPEC WRITES TO A DATABASE: a game, a live session and two players, none
 * of them cleaned up. It is skipped unless all of these are set, and it must
 * only ever point at a TEST Supabase project:
 *
 *   E2E_PLAYER_FLOW=1
 *   E2E_SUPABASE_URL          the test project's URL
 *   E2E_HOST_STORAGE_STATE    a saved sign-in of a host on that project, e.g.
 *                             playwright/.auth/host.json (a live credential)
 *
 * To save that sign-in, start the app against the test project, create the
 * playwright/.auth folder, then run the line below and sign in in the window it
 * opens (paste the emailed link into that same window):
 *
 *   npx playwright codegen --save-storage=playwright/.auth/host.json <app URL>/sign-in
 *
 * A run saves the refreshed sign-in back to the file. Make a new one if a run
 * says it was not accepted. .env.local must be present: it names the project
 * this spec refuses to touch.
 *
 * To run against a local build, also set NEXT_PUBLIC_SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to the test
 * project in the same shell (they override .env.local), and set PORT to a free
 * port so a running dev server is not reused. Then:
 *
 *   npx playwright test player-flow --project=phone
 *
 * It takes over a minute: the Final Round countdown is a real 60 seconds.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { devices, expect, test, type Page } from "@playwright/test";

const storageStatePath = process.env.E2E_HOST_STORAGE_STATE;
const testSupabaseUrl = process.env.E2E_SUPABASE_URL;
const enabled = process.env.E2E_PLAYER_FLOW === "1" && !!storageStatePath && !!testSupabaseUrl;

test.skip(!enabled, "Writes to a database: see the top of player-flow.spec.ts for how to opt in.");
// A retry would create a second game, and a trace would save the host's session.
test.describe.configure({ retries: 0 });
test.use({ trace: "off" });

const projectRef = (url: string) => new URL(url).hostname.split(".")[0];

/** The project in .env.local, which is the real one. */
function envLocalProjectRef(): string {
  const file = path.join(__dirname, "../..", ".env.local");
  // Without it there is no telling a test project from the real one.
  if (!existsSync(file)) throw new Error("No .env.local to compare against, so not running.");
  const line = /^\s*(?:export\s+)?NEXT_PUBLIC_SUPABASE_URL\s*=\s*["']?([^"'\s#]+)/m.exec(
    readFileSync(file, "utf8"),
  );
  // Refuse rather than guess when the file is there but can't be read.
  if (!line) throw new Error("Can't tell which project .env.local uses, so not running.");
  return projectRef(line[1]);
}

/**
 * Stops the run before anything is visited unless the host sign-in is for
 * E2E_SUPABASE_URL alone, and that is not the project in .env.local. A server
 * on any other project does not accept that sign-in, so nothing is created there.
 */
function assertTestProjectOnly(statePath: string, supabaseUrl: string) {
  const ref = projectRef(supabaseUrl);
  if (ref === envLocalProjectRef()) {
    throw new Error("E2E_SUPABASE_URL is the project in .env.local. Use a separate test project.");
  }
  const { cookies = [] } = JSON.parse(readFileSync(statePath, "utf8")) as {
    cookies?: { name: string }[];
  };
  const signedInTo = new Set(
    cookies.flatMap(({ name }) => /^sb-(.+)-auth-token(?:\.\d+)?$/.exec(name)?.[1] ?? []),
  );
  if (signedInTo.size !== 1 || !signedInTo.has(ref)) {
    throw new Error("The saved host sign-in must be for the E2E_SUPABASE_URL project and no other.");
  }
}

/** Scores, places and the countdown: numbers on a phone that are not answers. */
const PHONE_NUMBERS = /-?\$[\d,]+|\d+(?:st|nd|rd|th) of \d+|\d+\s+seconds left/g;

function answersIn(text: string, answers: readonly string[], allowed: readonly string[]) {
  let rest = text;
  for (const known of allowed) if (known) rest = rest.split(known).join(" ");
  rest = rest.replace(PHONE_NUMBERS, " ");
  return answers.filter((answer) => {
    const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(rest);
  });
}

/** Everything written on the page, hidden or not, including labels and field values. */
function pageWords(page: Page): Promise<string> {
  return page.evaluate(() => {
    const words: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement?.closest("script, style, template")) words.push(node.textContent ?? "");
    }
    for (const element of document.body.querySelectorAll("*")) {
      for (const name of ["aria-label", "title", "alt", "placeholder"]) {
        words.push(element.getAttribute(name) ?? "");
      }
      if (element instanceof HTMLInputElement) words.push(element.value);
    }
    return words.join(" ");
  });
}

/** The strings of a game view sent to a phone, leaving out ids and the phase name. */
function viewStrings(value: unknown, key = ""): string[] {
  if (key === "phase" || /id$|ids$/i.test(key)) return [];
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([name, inner]) =>
    // The revealed player's own typed answer is meant to be there.
    key === "reveal" && name === "answer" ? [] : viewStrings(inner, name),
  );
}

/** Finds game views anywhere in a response or a Realtime frame. */
function findViews(value: unknown): object[] {
  if (!value || typeof value !== "object") return [];
  if ("phase" in value && "players" in value) return [value];
  return Object.values(value).flatMap(findViews);
}

/** The JSON object starting at `start`, or "" if it never closes. */
function objectAt(text: string, start: number): string {
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === "\\") i++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return "";
}

/** The view a phone's page arrives with, from Next's payload in a document or RSC response. */
function initialViews(body: string): object[] {
  const chunks = [...body.matchAll(/self\.__next_f\.push\(\[1,("[^"\\]*(?:\\.[^"\\]*)*")\]\)/g)];
  const payload = chunks.length ? chunks.map((chunk) => JSON.parse(chunk[1]) as string).join("") : body;
  const marker = '"initialView":';
  const views: object[] = [];
  for (let at = payload.indexOf(marker); at >= 0; at = payload.indexOf(marker, at + 1)) {
    const json = objectAt(payload, at + marker.length);
    if (json) views.push(JSON.parse(json) as object);
  }
  return views;
}

/**
 * Collects the game views a phone receives: `arrived` from the page itself, and
 * `views` from those, the view endpoint and Realtime text frames.
 */
function watchViews(page: Page, views: object[], arrived: object[]) {
  const read = (body: string) => {
    try {
      views.push(...findViews(JSON.parse(body)));
    } catch {
      // Not JSON, so not a view.
    }
  };
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    const type = response.headers()["content-type"] ?? "";
    // A body lost to a reload is not one the phone showed.
    if (/^\/api\/sessions\/[^/]+\/view$/.test(pathname)) {
      response.text().then(read, () => {});
    } else if (pathname.startsWith("/join") && /text\/(html|x-component)/.test(type)) {
      response.text().then(
        (body) => {
          const found = initialViews(body);
          arrived.push(...found);
          views.push(...found);
        },
        () => {},
      );
    }
  });
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => read(String(payload))));
}

/** The number under "Score" or "Final score" on a phone. */
const scoreOf = (page: Page, label = "Score") =>
  page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd");

/** Joins by typing the code, with a random name from the app's own button. */
async function join(page: Page, code: string, taken?: string): Promise<string> {
  await page.goto("/join");
  await page.getByLabel("Game code").fill(code);
  await page.getByRole("button", { name: "Next" }).click();
  const field = page.getByLabel("Your name");
  await expect(async () => {
    await page.getByRole("button", { name: "Give me a fun name" }).click();
    await expect(field).toHaveValue(/\S/, { timeout: 1_000 });
    // A repeated name would be treated as a rejoin request.
    expect(await field.inputValue()).not.toBe(taken);
  }).toPass();
  const name = await field.inputValue();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByRole("heading", { name: "You're in!" })).toBeVisible();
  await expect(page.getByText("Waiting for host…")).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  return name;
}

test("a phone plays a whole game without ever being shown an answer", async ({
  page: phone,
  browser,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Phone viewport only: one game per run.");
  // Includes the 60 second Final Round.
  test.setTimeout(240_000);
  assertTestProjectOnly(storageStatePath!, testSupabaseUrl!);

  const hostContext = await browser.newContext({
    ...devices["Desktop Chrome"],
    baseURL,
    storageState: storageStatePath,
  });
  const otherContext = await browser.newContext({ ...devices["Pixel 7"], baseURL });
  let signedIn = false;
  try {
    const host = await hostContext.newPage();
    // "End round early" and "End session" ask first.
    host.on("dialog", (dialog) => void dialog.accept());
    const other = await otherContext.newPage();
    const views: object[] = [];
    const arrived: object[] = [];
    watchViews(phone, views, arrived);
    watchViews(other, views, arrived);

    // Host: a one round game with a Final Round.
    await host.goto("/games/new");
    await expect(host, "The saved host sign-in was not accepted.").toHaveURL(/\/games\/new$/);
    signedIn = true;
    const title = `E2E phone run ${Date.now().toString(36)}`;
    await host.getByLabel("Game name").fill(title);
    await host.getByLabel("Date", { exact: true }).fill(new Date().toISOString().slice(0, 10));
    await host.getByLabel("1 round").check();
    await host.getByRole("button", { name: "Create game" }).click();
    await host.waitForURL(/\/games\/(?!new$)[\w-]+$/);

    // Read the answers and pick the clues from the host's preview of the board.
    const answerSpans = host.locator("p", { hasText: /^Answer: / }).locator("span");
    // 6 categories of 5 clues, and the Final Round.
    await expect(answerSpans).toHaveCount(31);
    const answers = (await answerSpans.allInnerTexts()).map((answer) => answer.trim());
    const hidden = host.locator("li").filter({ has: host.getByText("Double Eureka!", { exact: true }) });
    const hiddenCategory = host.locator("article").filter({ has: hidden }).first();
    const hiddenCell = `${await hiddenCategory.locator("h3").innerText()} for ${await hidden
      .first()
      .locator("span")
      .first()
      .innerText()}`;
    const plainCategory = host
      .locator("article")
      .filter({ has: host.locator("li") })
      .filter({ hasNot: host.getByText("Double Eureka!", { exact: true }) })
      .first();
    const plainCell = `${await plainCategory.locator("h3").innerText()} for $200`;

    const popup = host.waitForEvent("popup");
    await host.getByRole("button", { name: `Launch ${title}` }).click();
    const display = await popup;
    await host.waitForURL(/\/control$/);
    await display.close();
    const code = (await host.getByText("Join code:").locator("strong").innerText()).trim();

    let name = "";
    let otherName = "";
    const noAnswers = async () => {
      for (const player of [phone, other]) {
        expect(answersIn(await pageWords(player), answers, [title, name, otherName])).toEqual([]);
      }
    };
    const click = (button: string) => host.getByRole("button", { name: button, exact: true }).click();
    const phoneSays = async (page: Page, text: string) => {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
      await noAnswers();
    };

    // Join, waiting room, how to play.
    name = await join(phone, code);
    await noAnswers();
    otherName = await join(other, code, name);
    await noAnswers();
    await expect(host.getByRole("heading", { name: "Players (2)" })).toBeVisible();

    await click("Start");
    await expect(phone.getByRole("heading", { name: "How to play" })).toBeVisible();
    await noAnswers();
    await click("Begin round");
    await phoneSays(phone, "Watch the TV for the next clue.");

    // Buzzing: locked, open, first, and someone else.
    await click(plainCell);
    await expect(phone.getByRole("button", { name: "Locked" })).toBeDisabled();
    await noAnswers();
    await click("Open buzzers");
    await expect(other.getByRole("button", { name: "BUZZ" })).toBeEnabled();
    await noAnswers();
    await phone.getByRole("button", { name: "BUZZ" }).click();
    await expect(phone.getByRole("button", { name: "You buzzed first!" })).toBeVisible();
    await expect(other.getByRole("button", { name: `Someone else got it: ${name}` })).toBeVisible();
    await noAnswers();
    await expect(host.getByText(`Buzzed: ${name}`)).toBeVisible();
    await click("Correct");
    await expect(scoreOf(phone)).toHaveText("$200");
    await expect(phone.getByText("1st of 2", { exact: true })).toBeVisible();
    await noAnswers();

    // Reload mid-round: same phone, same name and score.
    await phone.reload();
    await expect(phone.getByText(name, { exact: true })).toBeVisible();
    await expect(scoreOf(phone)).toHaveText("$200");
    await noAnswers();

    // Double Eureka!: only the picker gets a wager form.
    await click(hiddenCell);
    await host.getByRole("button", { name: `${name} ($200)` }).click();
    await phoneSays(other, "Double Eureka! A wager is being placed.");
    await expect(other.getByLabel("Your wager")).toHaveCount(0);
    await phone.getByLabel("Your wager").fill("300");
    await phone.getByRole("button", { name: "Lock in wager" }).click();
    await phoneSays(phone, "Your wager: $300, locked.");
    await expect(host.getByText(`${name} wagered $300`)).toBeVisible();
    await click("Correct");
    await expect(scoreOf(phone)).toHaveText("$500");
    await noAnswers();

    await click("Show scoreboard");
    await phoneSays(phone, "Check the scores on the TV.");
    await click("Hide scoreboard");
    await phoneSays(phone, "Watch the TV for the next clue.");

    // Final Round: the other phone is on $0, so it sits out.
    await click("End round early");
    await phoneSays(phone, "The Final Round is starting. Watch the TV.");
    await expect(other.getByRole("heading", { name: "You're sitting out this round" })).toBeVisible();
    await click("Open wagers");
    await phone.getByLabel("Your wager").fill("100");
    await noAnswers();
    await phone.getByRole("button", { name: "Lock in wager" }).click();
    await phoneSays(phone, "Your wager is locked.");
    await click("Lock wagers");
    await phoneSays(phone, "Wagers are in. Watch the TV.");
    await click("Show clue and start countdown");
    await phone.getByLabel("Your answer").fill("my end to end guess");
    await noAnswers();
    await phone.getByRole("button", { name: "Send answer" }).click();
    await phoneSays(phone, "Your answer is in.");

    // The answers lock themselves when the real countdown ends.
    const reveal = host.getByRole("button", { name: `Reveal ${name}` });
    await expect(reveal).toBeVisible({ timeout: 90_000 });
    await phoneSays(phone, "Final answers are in.");
    await reveal.click();
    await phoneSays(phone, "Watch the TV for the reveal.");
    await click("Right");

    // Results.
    await expect(phone.getByRole("heading", { name: "You won!" })).toBeVisible();
    await expect(scoreOf(phone, "Final score")).toHaveText("$600");
    await expect(other.getByRole("heading", { name: "Game over" })).toBeVisible();
    await expect(scoreOf(other, "Final score")).toHaveText("$0");
    await noAnswers();

    await click("End session");
    await expect(host.getByText("Session ended. The join code no longer works.")).toBeVisible();

    // Guards against the check above passing because nothing was collected.
    expect(views.length).toBeGreaterThan(0);
    expect(arrived.length).toBeGreaterThan(0);
    const sent = new Set(views.flatMap((view) => viewStrings(view)).map((text) => text.trim().toLowerCase()));
    expect(answers.filter((answer) => sent.has(answer.toLowerCase()))).toEqual([]);
  } finally {
    // Sign-ins rotate as they are used, so keep the newest one for the next run.
    if (signedIn) await hostContext.storageState({ path: storageStatePath });
    await hostContext.close();
    await otherContext.close();
  }
});

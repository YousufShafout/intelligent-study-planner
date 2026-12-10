import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 4, 12, 10, 30));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Study overview" }),
  ).toBeVisible();
}

test("adding or removing a session note keeps the session fixed", async ({
  page,
}) => {
  await visit(page);
  const openSession = page.getByRole("button", {
    name: "Open session",
    exact: true,
  });
  const dialog = page.getByRole("dialog");
  const notes = dialog.getByLabel("Notes (optional)");
  const keepFixed = dialog.getByRole("checkbox", {
    name: /Keep this session fixed/,
  });
  await openSession.click();
  await expect(keepFixed).not.toBeChecked();
  await notes.fill("Revisit the hardest question.");
  await expect(keepFixed).toBeChecked();
  // Hold the same storage lock that a second tab can own while saving.
  await page.evaluate(() =>
    new Promise<void>((acquired) => {
      void navigator.locks.request("folio.planner.v1", () =>
        new Promise<void>((release) => {
          window.addEventListener("release-test-lock", () => release(), { once: true });
          acquired();
        }),
      );
    }),
  );
  await dialog.getByRole("button", { name: "Save session" }).click();
  await expect.poll(() =>
    page.evaluate(async () => {
      const { pending } = await navigator.locks.query();
      return pending?.some((lock) => lock.name === "folio.planner.v1");
    }),
  ).toBe(true);
  await expect(dialog.locator('button[type="submit"]')).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("release-test-lock")));
  await expect(dialog).toBeHidden();
  await page.reload();
  await openSession.click();
  await expect(notes).toHaveValue("Revisit the hardest question.");
  await expect(keepFixed).toBeChecked();
  await notes.clear();
  await dialog.getByRole("button", { name: "Save session" }).click();
  await openSession.click();
  await expect(notes).toHaveValue("");
});

test("calendar editors keep keyboard focus and accept an end time at midnight", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "View calendar" }).click();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  const add = page.getByRole("button", { name: "Add commitment", exact: true });
  await add.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();

  await page.keyboard.press("Enter");
  await dialog.getByLabel("Commitment name").fill("Late rehearsal");
  await dialog.getByLabel("Start time").fill("23:15");
  await dialog.getByLabel("End time").fill("23:00");
  await dialog.getByRole("button", { name: "Add commitment" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "End time must be after start time.",
  );
  await expect(dialog.getByLabel("End time")).toBeFocused();
  await dialog.getByLabel("End time").fill("00:00");
  await dialog.getByRole("button", { name: "Add commitment" }).click();
  const commitment = page.getByRole("button", { name: /Late rehearsal/ });
  await expect(commitment).toHaveAccessibleDescription(/11:15 PM to 12:00 AM/);
  await commitment.click();
  await expect(dialog.getByLabel("End time")).toHaveValue("00:00");
  await dialog.getByRole("button", { name: "Save commitment" }).click();
  await expect(commitment).toHaveAccessibleDescription(/11:15 PM to 12:00 AM/);
});

test("calendar day selection gives keyboard users a focused control", async ({
  page,
}, testInfo) => {
  await visit(page);
  await page.getByRole("button", { name: "View calendar" }).click();
  const date = page.getByRole("button", { name: "Wed 13", exact: true });
  await expect(date).toHaveAccessibleDescription(/Wednesday, May 13/);
  await date.press("Enter");
  if (testInfo.project.name === "mobile") {
    await expect(date).toHaveAttribute("aria-pressed", "true");
    await expect(date).toBeFocused();
    await expect(
      page.locator(".fp-day-agenda button").first(),
    ).toHaveAccessibleDescription(/Wednesday, May 13/);
    return;
  }
  const dayView = page.getByRole("button", { name: "Day", exact: true });
  await expect(dayView).toHaveAttribute("aria-pressed", "true");
  await expect(dayView).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Wednesday, May 13" }),
  ).toBeVisible();
});

test("adjacent short events are both clickable in the calendar", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "View calendar" }).click();
  const add = page.getByRole("button", { name: "Add commitment", exact: true });
  const dialog = page.getByRole("dialog");
  for (const [name, start, end] of [
    ["First reminder", "07:00", "07:01"],
    ["Second reminder", "07:01", "07:02"],
  ]) {
    await add.click();
    await dialog.getByLabel("Commitment name").fill(name);
    await dialog.getByLabel("Start time").fill(start);
    await dialog.getByLabel("End time").fill(end);
    await dialog.getByRole("button", { name: "Add commitment" }).click();
  }
  for (const name of ["First reminder", "Second reminder"]) {
    await page
      .getByRole("button", { name: new RegExp(`^${name}`) })
      .click({ timeout: 3_000 });
    await expect(dialog.getByLabel("Commitment name")).toHaveValue(name);
    await page.keyboard.press("Escape");
  }
});

test("study availability can end at midnight with another window earlier in the day", async ({
  page,
}, testInfo) => {
  await visit(page);
  if (testInfo.project.name === "mobile")
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();

  const mondayEnd = page.getByLabel("Monday window 1 end");
  const preferredEnd = page.getByRole("textbox", { name: "To", exact: true });
  await expect(preferredEnd).toHaveAccessibleDescription("Midnight ends the day.");
  await mondayEnd.fill("00:00");
  await preferredEnd.fill("00:00");
  await page.getByRole("button", { name: "Add window for Monday" }).click();
  await expect(page.getByLabel("Monday window 2 start")).toHaveValue("00:00");
  await expect(page.getByLabel("Monday window 2 end")).toHaveValue("01:00");
  await page.getByRole("button", { name: "Save study settings" }).click();
  await expect(page.getByText("Study settings saved")).toBeVisible();
  await page.reload();
  await expect(mondayEnd).toHaveValue("00:00");
  await expect(preferredEnd).toHaveValue("00:00");
});

test("commitment dates use the supported calendar range", async ({ page }) => {
  await visit(page);
  await page.getByRole("button", { name: "View calendar" }).click();
  const add = page.getByRole("button", { name: "Add commitment", exact: true });
  const dialog = page.getByRole("dialog");
  const date = dialog.getByLabel("Date", { exact: true });
  const save = dialog.getByRole("button", { name: "Add commitment" });

  await add.click();
  await dialog.getByLabel("Commitment name").fill("Last supported date");
  await date.fill("10000-01-01");
  await save.click();
  await expect(dialog).toBeVisible();
  expect(
    await date.evaluate(
      (input: HTMLInputElement) => input.validity.rangeOverflow,
    ),
  ).toBe(true);
  await date.fill("9999-12-31");
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", { name: /December.*9999/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Next week" })).toBeDisabled();

  await add.click();
  await dialog.getByLabel("Commitment name").fill("First supported date");
  await date.fill("0001-01-01");
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: /January.*1/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Previous week" }),
  ).toBeDisabled();

  await add.click();
  await dialog.getByLabel("Commitment name").fill("A week spanning two years");
  await date.fill("2026-12-31");
  await save.click();
  await expect(
    page.getByRole("heading", { name: /December.*2026.*January.*2027/ }),
  ).toBeVisible();
});

test("planning pages and dialogs pass accessibility scans in each theme", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 568 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await visit(page);
  const mobile = testInfo.project.name === "mobile";
  async function navigate(name: string) {
    if (mobile)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true, level: 1 }),
    ).toBeVisible();
  }
  async function scan(name: string) {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map((node) => node.target),
        })),
        name,
      )
      .toEqual([]);
    await expect(page.locator("html")).toHaveJSProperty(
      "scrollWidth",
      await page.evaluate(() => document.documentElement.clientWidth),
    );
  }
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Use dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await navigate("Calendar");
    await scan(`${theme} calendar`);
    await page
      .getByRole("button", { name: "Add commitment", exact: true })
      .click();
    await scan(`${theme} commitment dialog`);
    await page.getByRole("dialog").getByLabel("Repeats").selectOption("weekly");
    await scan(`${theme} recurring commitment dialog`);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    await navigate("Subjects");
    await scan(`${theme} subjects`);
    await page.getByRole("button", { name: "Add topic", exact: true }).click();
    await scan(`${theme} topic dialog`);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    await navigate("Settings");
    await scan(`${theme} settings`);
  }
  expect(errors).toEqual([]);
});

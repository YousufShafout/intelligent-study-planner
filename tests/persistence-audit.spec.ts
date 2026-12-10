import { expect, test } from "@playwright/test";

const key = "folio.planner.v1";

test("opening a damaged workspace preserves the original saved data", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Study overview" }).waitFor();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key) !== null, key))
    .toBe(true);
  const broken = await page.evaluate((key) => {
    const db = JSON.parse(localStorage.getItem(key)!);
    db.personal.preferences.sessionMinutes = "forty";
    const damaged = JSON.stringify(db);
    localStorage.setItem(key, damaged);
    return damaged;
  }, key);
  await page.reload();
  await expect(page.getByRole("status")).toContainText(/temporary workspace/i);
  await expect(
    page.getByRole("heading", { name: "Study overview" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Personal workspace/ })
    .click();
  await page.getByRole("button", { name: "Add your first subject" }).waitFor();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    broken,
  );
});

test("resuming a stale tab cannot overwrite the workspace chosen in another tab", async ({
  context,
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 4, 12, 10, 30));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open session", exact: true })
    .waitFor();
  const stale = await context.newPage();
  // Simulate a suspended tab which missed the other tab's storage-event notification.
  await stale.addInitScript(() =>
    window.addEventListener(
      "storage",
      (e) => e.stopImmediatePropagation(),
      true,
    ),
  );
  await stale.clock.setFixedTime(new Date(2026, 4, 12, 10, 30));
  await stale.goto("/");
  await stale
    .getByRole("button", { name: "Open session", exact: true })
    .click();
  await stale
    .getByRole("checkbox", { name: /Keep this session fixed/ })
    .check();
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Personal workspace/ })
    .click();
  await page.getByRole("button", { name: "Add your first subject" }).waitFor();
  const latest = await page.evaluate((key) => localStorage.getItem(key), key);
  expect(JSON.parse(latest!).active).toBe("personal");
  await stale.getByRole("button", { name: "Save session" }).click();
  await expect(stale.getByRole("status")).toContainText(
    "Please try your change again",
  );
  expect(await stale.evaluate((key) => localStorage.getItem(key), key)).toBe(
    latest,
  );
  await stale.close();
});

test("a full storage quota keeps an edit available for the visit and warns the student", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 4, 12, 10, 30));
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open session", exact: true });
  await open.click();
  const original = await page.evaluate((key) => {
    const saved = localStorage.getItem(key);
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key)
        throw new DOMException("Storage is full", "QuotaExceededError");
      return setItem.call(this, name, value);
    };
    return saved;
  }, key);
  expect(original).not.toBeNull();
  const dialog = page.getByRole("dialog");
  const notes = dialog.getByLabel("Notes (optional)");
  await notes.fill("Available during this visit.");
  await dialog.getByRole("button", { name: "Save session" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText("this visit only");
  await open.click();
  await expect(notes).toHaveValue("Available during this visit.");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    original,
  );
});

import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function visit(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 4, 12, 10, 30));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Study overview" }),
  ).toBeVisible();
}

test("calendar commitments flag a conflict with a locked session and can be moved", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "Open session", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const start = await dialog.getByLabel("Start time").inputValue();
  const end = await dialog.getByLabel("End time").inputValue();
  await dialog
    .getByRole("checkbox", { name: /Keep this session fixed/ })
    .check();
  await dialog.getByRole("button", { name: "Save session" }).click();
  await page.getByRole("button", { name: "View calendar" }).click();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page
    .getByRole("button", { name: "Add commitment", exact: true })
    .click();
  await dialog.getByLabel("Commitment name").fill("Study group");
  await dialog.getByLabel("Start time").fill(start);
  await dialog.getByLabel("End time").fill(end);
  await dialog
    .getByRole("button", { name: "Add commitment", exact: true })
    .click();
  await expect(
    page.getByText(/Locked session.*overlaps a commitment/),
  ).toBeVisible();
  await page.getByRole("button", { name: /Study group/ }).click();
  await dialog.getByLabel("Start time").fill("07:00");
  await dialog.getByLabel("End time").fill("07:30");
  await dialog.getByRole("button", { name: "Save commitment" }).click();
  await expect(
    page.getByText(/Locked session.*overlaps a commitment/),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Study group/ })).toBeVisible();
});

test("a partial session updates the dashboard and survives reload", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "Open session", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Log outcome" }).click();
  await dialog
    .getByRole("combobox", { name: "Outcome", exact: true })
    .selectOption("partial");
  await dialog.getByLabel("Minutes studied").fill("8");
  await dialog.getByLabel("Practice score").fill("70");
  await dialog.getByLabel("Confidence").selectOption("4");
  await dialog.getByRole("button", { name: "Save outcome" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".schedule-row .status.partial")).toBeVisible();
  await page.reload();
  await expect(page.locator(".schedule-row .status.partial")).toBeVisible();
});

test("a session can be locked and the calendar supports both views", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "Open session" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("checkbox", { name: /Keep this session fixed/ })
    .check();
  await dialog.getByRole("button", { name: "Save session" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Open session" }).click();
  await expect(
    dialog.getByRole("checkbox", { name: /Keep this session fixed/ }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "View calendar" }).click();
  await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.getByRole("button", { name: "Next day" })).toBeVisible();
  await expect(page.locator("html")).toHaveJSProperty(
    "scrollWidth",
    await page.evaluate(() => document.documentElement.clientWidth),
  );
});

test("personal onboarding creates a plan without changing the example", async ({
  page,
}) => {
  await visit(page);
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Personal workspace/ })
    .click();
  await page.getByRole("button", { name: "Add your first subject" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Subject name").fill("History");
  await dialog.getByLabel("Exam date").fill("2026-06-10");
  await dialog.getByLabel("Target grade").fill("A");
  await dialog
    .getByRole("button", { name: "Add subject", exact: true })
    .click();
  await page.getByRole("button", { name: "Add topic" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Topic name").fill("The industrial revolution");
  await dialog.getByRole("button", { name: "Add topic", exact: true }).click();
  await page.getByRole("button", { name: "Continue to study routine" }).click();
  await page.getByRole("button", { name: "Create my plan" }).click();
  await expect(
    page.getByRole("heading", {
      name: "The industrial revolution",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "The industrial revolution",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Example workspace/ })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "The industrial revolution",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("overview meets automated WCAG checks in both themes", async ({
  page,
}) => {
  await visit(page);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Use dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  }
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
});

test("analytics shows the selected topic and exam readiness on both layouts", async ({
  page,
}, testInfo) => {
  await visit(page);
  if (testInfo.project.name === "mobile")
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Analytics", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Study analytics" }),
  ).toBeVisible();
  const topic = page.getByRole("combobox", { name: /Topic/ });
  await topic.selectOption({ label: "Biology · Gene expression" });
  await expect(topic.locator("option:checked")).toHaveText(
    "Biology · Gene expression",
  );
  await expect(
    page.getByRole("heading", { name: "Remaining workload" }),
  ).toBeVisible();
  await expect(
    page.getByText(/This planning estimate does not predict a grade/),
  ).toBeVisible();
  await page.getByText("View daily counts", { exact: true }).click();
  const counts = page.getByRole("table", { name: "Scheduled and completed sessions by date" });
  await expect(counts.getByRole("rowheader")).toHaveCount(7);
  await page.getByText("View mastery history", { exact: true }).click();
  const history = page.getByRole("table", { name: "Gene expression mastery history" });
  await expect(history.getByRole("cell").first()).toHaveText(/^\d+%$/);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "Use dark mode" }).click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    ).toEqual([]);
  }
});

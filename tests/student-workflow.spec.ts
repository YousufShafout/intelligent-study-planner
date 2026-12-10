import { expect, test, type Page } from "@playwright/test";
import type { PlannerState } from "../src/lib/model";

const today = "2026-05-12";
const topic = "Interpreting population data";

async function personalState(page: Page): Promise<PlannerState> {
  return page.evaluate(
    () => JSON.parse(localStorage.getItem("folio.planner.v1")!).personal,
  );
}

// Independent accounting over the actual saved timetable, without invoking the scheduler.
function checkTimetable(state: PlannerState) {
  const byDay = Map.groupBy(
    state.sessions.filter(
      (s) =>
        s.status === "planned" ||
        s.status === "completed" ||
        s.status === "partial",
    ),
    (s) => s.date,
  );
  for (const [date, sessions] of byDay) {
    const day = new Date(date + "T12:00:00").getDay();
    expect(state.preferences.restDays).not.toContain(day);
    let minutes = 0;
    const order = sessions.sort((a, b) => a.start - b.start);
    for (const [index, s] of order.entries()) {
      const subject = state.subjects.find((sub) => sub.id === s.subjectId)!;
      expect(s.date < subject.examDate).toBe(true);
      expect(
        state.preferences.availability.some(
          (w) => w.weekday === day && w.start <= s.start && s.end <= w.end,
        ),
      ).toBe(true);
      expect(
        state.commitments.some(
          (c) =>
            (c.date ? c.date === s.date : c.weekdays.includes(day)) &&
            s.start < c.end &&
            s.end > c.start,
        ),
      ).toBe(false);
      if (index)
        expect(s.start - order[index - 1].end).toBeGreaterThanOrEqual(
          state.preferences.breakMinutes,
        );
      minutes += s.status === "planned" ? s.end - s.start : s.minutesDone;
    }
    expect(minutes).toBeLessThanOrEqual(state.preferences.maxDailyMinutes);
  }
}

test("a student recovers a missed session, records partial work and postpones the rest", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.clock.setFixedTime(new Date(2026, 4, 12, 15, 0));
  await page.goto("/");
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Personal workspace/ })
    .click();
  await page.getByRole("button", { name: "Add your first subject" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Subject name").fill("Environmental science");
  await dialog.getByLabel("Exam date").fill("2026-06-05");
  await dialog
    .getByRole("button", { name: "Add subject", exact: true })
    .click();
  await page.getByRole("button", { name: "Add topic" }).click();
  await dialog.getByLabel("Topic name").fill(topic);
  await dialog.getByLabel(/Study estimate/).fill("240");
  await dialog.getByLabel("Current mastery (%)").fill("40");
  await dialog.getByRole("button", { name: "Add topic", exact: true }).click();
  await page.getByRole("button", { name: "Continue to study routine" }).click();
  await page.getByRole("button", { name: "Wed rest day" }).click();
  await page.getByRole("button", { name: "Create my plan" }).click();
  await expect(
    page.getByRole("heading", { name: topic, exact: true }),
  ).toBeVisible();
  const original = await personalState(page);
  checkTimetable(original);
  const first = original.sessions.find(
    (s) => s.date === today && s.status === "planned",
  )!;
  expect(first.start).toBe(16 * 60);
  expect(first.end - first.start).toBe(40);
  await page.clock.setFixedTime(new Date(2026, 4, 12, 16, 41));
  await page.reload();
  const missedRow = page.getByRole("button", {
    name: new RegExp("16:00.*missed", "i"),
  });
  await expect(missedRow).toBeVisible();
  await missedRow.click();
  await dialog
    .getByRole("combobox", { name: "Outcome", exact: true })
    .selectOption("completed");
  await dialog.getByLabel("Practice score").fill("80");
  await dialog.getByRole("button", { name: "Save outcome" }).click();
  await expect(dialog).toHaveCount(0);
  let state = await personalState(page);
  const completed = state.sessions.find((s) => s.id === first.id)!;
  expect(completed.minutesDone).toBe(40);
  expect(state.topics[0].mastery).toBe(56);
  const next = state.sessions.find(
    (s) => s.date === today && s.status === "planned",
  )!;
  // Allow part of the new session to pass before recording an early stop.
  await page.clock.setFixedTime(new Date(2026, 4, 12, 0, next.start + 12));
  await page.reload();
  await page.getByRole("button", { name: "Open session", exact: true }).click();
  await dialog.getByRole("button", { name: "Log outcome" }).click();
  await dialog
    .getByRole("combobox", { name: "Outcome", exact: true })
    .selectOption("partial");
  await dialog.getByLabel("Minutes studied").fill("12");
  await dialog.getByLabel("Practice score").fill("70");
  await dialog.getByLabel("Confidence").selectOption("4");
  await dialog.getByRole("button", { name: "Save outcome" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator(".metrics-strip").getByText("52m", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".schedule-row").filter({ hasText: "partial" }),
  ).toContainText("12m studied of");
  await expect(
    page.locator(".metrics-strip").getByText("3h 8m", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".activity-total")).toContainText("52m");
  await page.getByRole("button", { name: "Open session", exact: true }).click();
  await dialog
    .getByRole("button", { name: /^(Log outcome|Postpone)$/ })
    .click();
  await dialog
    .getByRole("combobox", { name: "Outcome", exact: true })
    .selectOption("postponed");
  await dialog.getByLabel(/Reschedule on or after/).fill("2026-05-18");
  await dialog.getByRole("button", { name: "Postpone session" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".activity-total")).toContainText("52m");
  state = await personalState(page);
  expect(state.sessions.find((s) => s.id === first.id)).toEqual(completed);
  expect(state.topics[0].confidence).toBe(4);
  expect(state.sessions.filter((s) => s.status === "postponed")).toHaveLength(
    1,
  );
  const pending = state.sessions.filter((s) => s.status === "planned");
  expect(pending.length).toBeGreaterThan(0);
  expect(pending.every((s) => s.date >= "2026-05-18")).toBe(true);
  checkTimetable(state);
  expect(errors).toEqual([]);
});

test("the saved dark theme applies while application JavaScript is still loading", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("folio.theme.v1", "dark"),
  );
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await ready;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  } finally {
    release();
  }
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
});

test("valid long labels fit a 320px overview and the weekly chart exposes its values", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByRole("heading", { name: "Study overview" }).waitFor();
  await page.evaluate(() => {
    const key = "folio.planner.v1";
    const db = JSON.parse(localStorage.getItem(key)!);
    const state: PlannerState = db.demo;
    state.subjects.forEach((s) => {
      s.name = "Interdisciplinary".repeat(4);
    });
    state.topics.forEach((t) => {
      t.name = "Electromagnetism".repeat(6);
    });
    localStorage.setItem(key, JSON.stringify(db));
  });
  await page.reload();
  await page.getByRole("heading", { name: "Study overview" }).waitFor();
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 320);
  expect(
    await page
      .locator(".focus-content h2")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  const bar = page
    .getByRole("group", { name: "Daily study time" })
    .getByRole("button")
    .first();
  await bar.focus();
  await expect(page.locator(".week-reading")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".week-reading")).toHaveCount(0);
});

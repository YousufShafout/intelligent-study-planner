import { describe, expect, it } from "vitest";
import {
  addDays,
  editSession,
  generatePlan,
  getPlanWarnings,
  localDate,
  recordOutcome,
  remainingMinutes,
} from "./engine";
import {
  defaultPreferences,
  topicMastery,
  type PlannerState,
  type Session,
  type Subject,
  type Topic,
} from "./model";

const today = "2027-01-04"; // Monday
const options = { today, days: 14 };
const subject = (id: string, days = 20): Subject => ({
  id,
  name: id,
  examDate: addDays(today, days),
  target: 85,
  priority: 3,
  color: "#aabbcc",
});
const topic = (
  id: string,
  subjectId = "math",
  changes: Partial<Topic> = {},
): Topic => ({
  id,
  subjectId,
  name: id,
  confidence: 3,
  mastery: 45,
  estimatedMinutes: 120,
  importance: 3,
  prerequisiteIds: [],
  ...changes,
});
const session = (changes: Partial<Session> = {}): Session => ({
  id: "s1",
  date: today,
  start: 960,
  end: 1000,
  topicId: "algebra",
  subjectId: "math",
  kind: "learn",
  status: "planned",
  minutesDone: 0,
  reason: "Test fixture",
  locked: false,
  ...changes,
});
function planner(): PlannerState {
  return {
    subjects: [subject("math")],
    topics: [topic("algebra")],
    preferences: defaultPreferences(),
    commitments: [],
    sessions: [],
    revisions: [],
  };
}

describe("calendar and capacity", () => {
  it("uses both available sessions when preferred hours fall in the middle of the window", () => {
    const state = planner();
    state.preferences.availability = [{ weekday: 1, start: 960, end: 1050 }];
    state.preferences.preferredStart = 985;
    state.subjects[0].examDate = addDays(today, 1);
    state.topics[0].estimatedMinutes = 80;
    const result = generatePlan(state, { today, days: 1 });
    expect(result.state.sessions.map((s) => [s.start, s.end])).toEqual([
      [960, 1000],
      [1010, 1050],
    ]);
    expect(result.warnings).toEqual([]);
  });
  it("counts work retained outside a shorter generation window", () => {
    const state = planner();
    state.topics[0].estimatedMinutes = 40;
    state.sessions = [session({ date: addDays(today, 3) })];
    const result = generatePlan(state, { today, days: 1 });
    expect(result.state.sessions).toEqual(state.sessions);
  });
  it("reports one shared capacity deficit for subjects with the same future deadline", () => {
    const state = planner();
    state.preferences.availability = [];
    state.subjects.push(subject("english"));
    state.topics.push(topic("essay", "english"));
    const result = generatePlan(state, { today, days: 1 });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("240 more minutes");
  });
  it("allocates the exact outstanding minutes for a short final block", () => {
    const state = planner();
    state.topics[0].estimatedMinutes = 45;
    const result = generatePlan(state, { today, days: 1 });
    expect(
      result.state.sessions.reduce((total, s) => total + s.end - s.start, 0),
    ).toBe(45);
  });
  it("protects initial work due tomorrow when a stronger later subject competes for the last slot", () => {
    const state = planner();
    state.preferences.maxDailyMinutes = 40;
    state.subjects = [
      subject("math", 1),
      { ...subject("english", 2), priority: 5 },
    ];
    state.topics = [
      topic("math", "math", {
        estimatedMinutes: 40,
        confidence: 5,
        mastery: 95,
        importance: 1,
      }),
      topic("english", "english", {
        estimatedMinutes: 40,
        confidence: 1,
        mastery: 0,
        importance: 5,
      }),
    ];
    const result = generatePlan(state, { today, days: 2 });
    expect(result.state.sessions.map((s) => s.subjectId)).toEqual([
      "math",
      "english",
    ]);
    expect(result.warnings).toEqual([]);
  });
  it("uses local calendar dates across leap days and year boundaries", () => {
    expect(localDate(new Date(2028, 1, 29, 23, 50))).toBe("2028-02-29");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("9999-12-31", 14)).toBe("9999-12-31");
    expect(addDays("0001-01-01", -1)).toBe("0001-01-01");
    const earlyDate = new Date(2000, 0, 1);
    earlyDate.setFullYear(1);
    expect(localDate(earlyDate)).toBe("0001-01-01");
    expect(() => generatePlan(planner(), { today: "0000-12-31" })).toThrow(
      /valid local date/,
    );
    const state = planner();
    state.subjects[0].examDate = "9999-12-31";
    const last = generatePlan(state, { today: "9999-12-30", days: 14 });
    expect(last.state.sessions.length).toBeGreaterThan(0);
    expect(last.state.sessions.every((s) => s.date === "9999-12-30")).toBe(
      true,
    );
  });
  it("gives deterministic results without changing its input or duplicating revisions", () => {
    const state = planner();
    const before = structuredClone(state);
    const first = generatePlan(state, options);
    expect(first.state.sessions.length).toBeGreaterThan(0);
    expect(state).toEqual(before);
    expect(generatePlan(state, options)).toEqual(first);
    expect(generatePlan(first.state, options)).toEqual(first);
  });
  it("fits merged weekly windows, one-off and recurring commitments, breaks, daily limits, rest days and the clock", () => {
    const state = planner();
    state.topics[0].estimatedMinutes = 1000;
    state.preferences.availability.push({ weekday: 1, start: 960, end: 1200 });
    state.preferences.restDays = [2];
    state.commitments = [
      { id: "school", title: "School", weekdays: [1], start: 1020, end: 1040 },
      {
        id: "meal",
        title: "Dinner",
        weekdays: [],
        date: today,
        start: 1090,
        end: 1120,
      },
    ];
    const plan = generatePlan(state, { today, nowMinute: 975, days: 2 }).state
      .sessions;
    expect(plan.length).toBeGreaterThan(1);
    expect(
      plan.every((s) => s.date === today && s.start >= 975 && s.end <= 1200),
    ).toBe(true);
    expect(plan.every((s) => s.end <= 1020 || s.start >= 1040)).toBe(true);
    expect(plan.every((s) => s.end <= 1090 || s.start >= 1120)).toBe(true);
    expect(plan.slice(1).every((s, i) => s.start - plan[i].end >= 10)).toBe(
      true,
    );
    expect(plan.reduce((n, s) => n + s.end - s.start, 0)).toBeLessThanOrEqual(
      120,
    );
  });
  it("uses peak hours when a full session fits", () => {
    const state = planner();
    state.preferences = {
      ...state.preferences,
      preferredStart: 1080,
      preferredEnd: 1140,
      maxDailyMinutes: 40,
    };
    expect(
      generatePlan(state, { today, days: 1 }).state.sessions[0].start,
    ).toBe(1080);
  });
  it("keeps breaks across midnight for both generated and fixed sessions", () => {
    const state = planner();
    state.preferences.availability = [
      { weekday: 1, start: 1400, end: 1440 },
      { weekday: 2, start: 0, end: 60 },
    ];
    state.preferences.breakMinutes = 15;
    const plan = generatePlan(state, { today, days: 2 }).state;
    const first = plan.sessions[0],
      second = plan.sessions[1];
    expect(first.end).toBe(1440);
    expect(second.start).toBeGreaterThanOrEqual(15);
    expect(() =>
      editSession(plan, second.id, { start: 5, end: 45 }, options),
    ).toThrow(/break/);
    state.sessions = [
      session({
        id: "midnight",
        date: addDays(today, 1),
        start: 0,
        end: 40,
        locked: true,
      }),
    ];
    const before = generatePlan(state, { today, days: 1 }).state.sessions.find(
      (s) => s.date === today,
    )!;
    expect(before.end).toBeLessThanOrEqual(1425);
  });
  it("preserves current, locked and historical sessions and marks expired plans as missed", () => {
    const state = planner();
    const locked = session({
      id: "locked",
      date: addDays(today, 1),
      locked: true,
    });
    const history = session({
      id: "done",
      date: addDays(today, -1),
      minutesDone: 20,
      status: "partial",
    });
    const current = session({ id: "current", start: 970, end: 1010 });
    state.sessions = [
      history,
      current,
      locked,
      session({ id: "expired", date: addDays(today, -1) }),
    ];
    const result = generatePlan(state, { ...options, nowMinute: 995 });
    expect(result.state.sessions).toEqual(
      expect.arrayContaining([locked, history, current]),
    );
    expect(result.state.sessions.find((s) => s.id === "expired")?.status).toBe(
      "missed",
    );
    expect(
      result.state.sessions
        .filter((s) => s.date === today && s.id !== "current")
        .every((s) => s.start >= 1020),
    ).toBe(true);
    expect(remainingMinutes(result.state, "algebra")).toBe(100);
  });
  it("keeps locked work and reports a conflicting commitment after a settings change", () => {
    const state = planner();
    state.sessions = [session({ locked: true })];
    state.commitments = [
      { id: "club", title: "Club", weekdays: [1], start: 945, end: 1005 },
    ];
    const result = generatePlan(state, options);
    expect(result.state.sessions).toContainEqual(state.sessions[0]);
    expect(result.warnings.join(" ")).toMatch(/Locked session.*commitment/);
    expect(getPlanWarnings(result.state, options)).toEqual(result.warnings);
  });
  it("reports infeasible workloads and stops scheduling on exam day", () => {
    const state = planner();
    state.subjects[0].examDate = addDays(today, 1);
    state.topics[0].estimatedMinutes = 500;
    const result = generatePlan(state, options);
    expect(result.state.sessions.every((s) => s.date === today)).toBe(true);
    // All 120 available minutes go to the initial workload under pressure.
    expect(result.warnings.join(" ")).toMatch(/380 minutes/);
    state.preferences.availability = [];
    state.subjects[0].examDate = addDays(today, 18);
    const empty = generatePlan(state, options);
    expect(empty.state.sessions).toHaveLength(0);
    expect(empty.warnings.join(" ")).toMatch(/500 more minutes/);
    state.subjects[0].examDate = today;
    const examDay = generatePlan(state, options);
    expect(examDay.state.sessions).toHaveLength(0);
    expect(examDay.warnings.join(" ")).toMatch(/500 minutes.*without a slot/);
  });
});

describe("learning priorities", () => {
  it("shortens the next recall after difficult feedback, then resumes spaced retrieval", () => {
    const state = planner();
    state.subjects[0].examDate = addDays(today, 30);
    state.topics[0].estimatedMinutes = 40;
    state.sessions = [
      session({
        id: "learned",
        date: addDays(today, -6),
        minutesDone: 40,
        status: "completed",
      }),
      session({
        id: "difficult",
        date: addDays(today, -1),
        minutesDone: 20,
        status: "completed",
        kind: "recall",
        feedback: "hard",
      }),
    ];
    const recalls = generatePlan(state, {
      today,
      days: 12,
    }).state.sessions.filter(
      (s) => s.status === "planned" && s.kind === "recall",
    );
    expect(recalls.map((s) => s.date)).toEqual([today, addDays(today, 7)]);
  });
  it.each([
    ["mastery gap", { mastery: 10 }],
    ["low confidence", { confidence: 1 }],
    ["importance", { importance: 5 }],
    ["workload", { estimatedMinutes: 240 }],
  ] as const)(
    "selects a topic with greater %s when other factors are equal",
    (_, changes) => {
      const state = planner();
      state.topics = [topic("a"), topic("z", "math", changes)];
      expect(
        generatePlan(state, { today, days: 1 }).state.sessions[0].topicId,
      ).toBe("z");
    },
  );
  it("gives earlier and higher-priority exams greater weight, and interleaves matched subjects", () => {
    const state = planner();
    state.subjects.push(subject("english", 20));
    state.topics = [topic("a", "math"), topic("z", "english")];
    const same = generatePlan(state, { today, days: 1 }).state.sessions;
    expect(same[0].subjectId).not.toBe(same[1].subjectId);
    state.subjects[1].priority = 5;
    expect(
      generatePlan(state, { today, days: 1 }).state.sessions[0].subjectId,
    ).toBe("english");
    state.subjects[1].priority = 3;
    state.subjects[1].examDate = addDays(today, 2);
    expect(
      generatePlan(state, { today, days: 1 }).state.sessions[0].subjectId,
    ).toBe("english");
  });
  it("uses a low practice score to prioritise a matched topic", () => {
    const state = planner();
    state.topics = [topic("a"), topic("z")];
    state.sessions = ["a", "z"].map((id, i) =>
      session({
        id,
        topicId: id,
        date: addDays(today, -2),
        status: "completed",
        minutesDone: 40,
        start: 960 + i * 50,
        end: 1000 + i * 50,
        score: i ? 35 : 95,
      }),
    );
    state.sessions[1].start = 900;
    state.sessions[1].end = 940;
    state.sessions.push(
      session({
        id: "other",
        topicId: "other",
        subjectId: "other",
        date: addDays(today, -1),
        status: "completed",
        minutesDone: 40,
      }),
    );
    const equalScores = {
      ...state,
      sessions: state.sessions.map((s) => ({ ...s, score: 95 })),
    };
    expect(
      generatePlan(equalScores, { today, days: 1 }).state.sessions.find(
        (s) => s.status === "planned",
      )?.topicId,
    ).toBe("a");
    expect(
      generatePlan(state, { today, days: 1 }).state.sessions.find(
        (s) => s.status === "planned",
      )?.topicId,
    ).toBe("z");
  });
  it("places prerequisites earlier and leaves cycles unscheduled", () => {
    const state = planner();
    state.topics = [
      topic("algebra", "math", { estimatedMinutes: 40 }),
      topic("calculus", "math", {
        prerequisiteIds: ["algebra"],
        importance: 5,
      }),
    ];
    const first = generatePlan(state, { today, days: 1 }).state.sessions;
    expect(first.map((s) => s.topicId).slice(0, 2)).toEqual([
      "algebra",
      "calculus",
    ]);
    state.topics[0].prerequisiteIds = ["calculus"];
    const cyclic = generatePlan(state, options);
    expect(cyclic.state.sessions).toHaveLength(0);
    expect(cyclic.warnings.join(" ")).toMatch(/circular prerequisite/);
  });
  it("schedules spaced retrieval, final-week revision, and timed past papers", () => {
    const state = planner();
    state.topics[0].estimatedMinutes = 40;
    state.sessions = [
      session({
        date: addDays(today, -1),
        status: "completed",
        minutesDone: 40,
      }),
    ];
    const generated = generatePlan(state, {
      today,
      days: 20,
    }).state.sessions.filter((s) => s.status === "planned");
    expect(
      generated
        .filter((s) => s.kind === "recall")
        .slice(0, 3)
        .map((s) => s.date),
    ).toEqual([today, addDays(today, 3), addDays(today, 10)]);
    expect(generated.some((s) => s.kind === "past-paper")).toBe(true);
    expect(generated.some((s) => s.kind === "revision")).toBe(true);
  });
});

describe("feedback and manual changes", () => {
  it("reallocates initial work when a manual change switches a block to revision", () => {
    const state = planner();
    state.topics[0].estimatedMinutes = 40;
    state.sessions = [session()];
    const result = editSession(
      state,
      "s1",
      { kind: "revision" },
      options,
    ).state;
    expect(result.sessions.find((s) => s.id === "s1")).toMatchObject({
      kind: "revision",
      locked: true,
    });
    expect(
      result.sessions
        .filter((s) => s.kind === "learn" || s.kind === "practice")
        .reduce((sum, s) => sum + s.end - s.start, 0),
    ).toBe(40);
  });
  it("preserves later topic reassessments when backfilling an earlier session", () => {
    const initial = planner();
    initial.sessions = [
      session({ id: "earlier", date: addDays(today, -1), status: "missed" }),
      session({ id: "later", status: "missed" }),
    ];
    const state = recordOutcome(
      initial,
      "later",
      { status: "completed", score: 85, confidence: 5 },
      options,
    ).state;
    state.topics[0] = { ...state.topics[0], mastery: 80, confidence: 4 };
    const late = recordOutcome(
      state,
      "earlier",
      { status: "completed", score: 10, confidence: 1 },
      options,
    ).state;
    expect(late.topics[0]).toMatchObject({ mastery: 80, confidence: 4 });
  });
  it("keeps legacy outcome snapshots when their starting estimate is unknown", () => {
    const initial = planner();
    initial.sessions = [
      session({ id: "earlier", date: addDays(today, -1), status: "missed" }),
      session({
        id: "later",
        status: "completed",
        minutesDone: 40,
        masteryAfter: 70,
        confidence: 4,
      }),
    ];
    initial.topics[0] = { ...initial.topics[0], mastery: 70, confidence: 4 };
    const late = recordOutcome(
      initial,
      "earlier",
      { status: "completed", score: 10, confidence: 1 },
      options,
    ).state;
    expect(late.topics[0]).toMatchObject({ mastery: 70, confidence: 4 });
    expect(late.sessions.find((s) => s.id === "later")).toEqual(
      initial.sessions[1],
    );
    expect(
      late.sessions.find((s) => s.id === "earlier")?.masteryAfter,
    ).toBeUndefined();
  });
  it("preserves a note edit across a later regeneration", () => {
    const state = planner();
    state.sessions = [session()];
    const edited = editSession(
      state,
      "s1",
      { notes: "Bring formula sheet" },
      options,
    ).state;
    expect(
      generatePlan(edited, options).state.sessions.find((s) => s.id === "s1"),
    ).toMatchObject({ locked: true, notes: "Bring formula sheet" });
  });
  it("respects fixed recall and past-paper activities when filling earlier availability", () => {
    const state = planner();
    state.subjects[0].examDate = addDays(today, 4);
    state.topics[0].estimatedMinutes = 40;
    state.sessions = [
      session({
        id: "past",
        date: addDays(today, -1),
        status: "completed",
        minutesDone: 40,
      }),
      session({
        id: "recall",
        kind: "recall",
        start: 1050,
        end: 1070,
        locked: true,
      }),
      session({
        id: "paper",
        kind: "past-paper",
        date: addDays(today, 2),
        locked: true,
      }),
    ];
    const planned = generatePlan(state, options).state.sessions.filter(
      (s) => s.status === "planned",
    );
    expect(planned.filter((s) => s.date === today).map((s) => s.id)).toEqual([
      "recall",
    ]);
    expect(
      planned.filter((s) => s.kind === "past-paper").map((s) => s.id),
    ).toEqual(["paper"]);
  });
  it("produces the same mastery and confidence when yesterday's work is logged late", () => {
    const initial = planner();
    initial.sessions = [
      session({ id: "earlier", date: addDays(today, -1), status: "missed" }),
      session({ id: "later", status: "missed" }),
    ];
    const older = { status: "completed", score: 10, confidence: 1 } as const;
    const newer = { status: "completed", score: 90, confidence: 5 } as const;
    const chronological = recordOutcome(
      recordOutcome(initial, "earlier", older, options).state,
      "later",
      newer,
      options,
    ).state;
    const late = recordOutcome(
      recordOutcome(initial, "later", newer, options).state,
      "earlier",
      older,
      options,
    ).state;
    expect(late.topics).toEqual(chronological.topics);
    expect(late.sessions).toEqual(chronological.sessions);
  });
  it("retains partial work, score and confidence separately and adapts pending work", () => {
    const state = planner();
    state.sessions = [session()];
    const result = recordOutcome(
      state,
      "s1",
      {
        status: "partial",
        minutesDone: 15,
        feedback: "hard",
        confidence: 2,
        score: 20,
      },
      { ...options, nowMinute: 1000 },
    );
    expect(result.state.sessions.find((s) => s.id === "s1")).toMatchObject({
      status: "partial",
      minutesDone: 15,
      score: 20,
      masteryAfter: 35,
    });
    expect(result.state.topics[0]).toMatchObject({
      confidence: 2,
      mastery: 35,
    });
    expect(remainingMinutes(result.state, "algebra")).toBe(105);
    expect(result.state.sessions.some((s) => s.status === "planned")).toBe(
      true,
    );
    expect(() =>
      recordOutcome(result.state, "s1", { status: "completed" }, options),
    ).toThrow();
  });
  it("logs missed work without subtracting time and reschedules postponed work from the chosen day", () => {
    const state = planner();
    state.sessions = [session()];
    const missed = recordOutcome(state, "s1", { status: "missed" }, options);
    expect(remainingMinutes(missed.state, "algebra")).toBe(120);
    expect(
      missed.state.sessions
        .filter((s) => s.date === today && s.status === "planned")
        .every((s) => s.start >= 1000),
    ).toBe(true);
    const resume = addDays(today, 3);
    const result = recordOutcome(
      state,
      "s1",
      { status: "postponed", postponeUntil: resume },
      options,
    );
    expect(
      result.state.sessions.find((s) => s.status === "planned")?.date,
    ).toBe(resume);
    expect(result.state.sessions.find((s) => s.id === "s1")?.status).toBe(
      "postponed",
    );
  });
  it("guards against invalid outcome minutes and scores", () => {
    const state = planner();
    state.sessions = [session()];
    expect(() =>
      recordOutcome(
        state,
        "s1",
        { status: "partial", minutesDone: 0 },
        options,
      ),
    ).toThrow(/minutes/);
    expect(() =>
      recordOutcome(state, "s1", { status: "completed", score: 101 }, options),
    ).toThrow(/score/);
    expect(() =>
      recordOutcome(
        state,
        "s1",
        { status: "postponed", postponeUntil: today },
        options,
      ),
    ).toThrow(/later/);
  });
  it("validates time, dates, prerequisite order, breaks and daily workload before changing the plan", () => {
    const state = planner();
    state.sessions = [session(), session({ id: "s2", start: 1010, end: 1050 })];
    expect(() =>
      editSession(state, "s1", { start: 1000, end: 1040 }, options),
    ).toThrow(/break/);
    expect(() =>
      editSession(state, "s1", { start: 400, end: 440 }, options),
    ).toThrow(/availability/);
    expect(() =>
      editSession(state, "s1", { date: "2027-02-31" }, options),
    ).toThrow(/valid date/);
    expect(() =>
      editSession(state, "s1", { date: state.subjects[0].examDate }, options),
    ).toThrow(/exam/);
    state.preferences.maxDailyMinutes = 80;
    expect(() =>
      editSession(state, "s1", { start: 1060, end: 1120 }, options),
    ).toThrow(/daily study limit/);
    state.topics.push(
      topic("calculus", "math", { prerequisiteIds: ["algebra"] }),
    );
    expect(() =>
      editSession(state, "s1", { topicId: "calculus" }, options),
    ).toThrow(/prerequisite/);
    expect(state.revisions).toHaveLength(0);
  });
  it("protects a manually moved session and records the edit", () => {
    const state = planner();
    state.sessions = [session()];
    const result = editSession(
      state,
      "s1",
      { date: addDays(today, 2), start: 1070, end: 1110 },
      options,
    );
    const moved = result.state.sessions.find((s) => s.id === "s1")!;
    expect(moved).toMatchObject({
      id: "s1",
      date: addDays(today, 2),
      locked: true,
    });
    expect(result.state.revisions[0].summary).toMatch(/Moved/);
    expect(generatePlan(result.state, options).state.sessions).toContainEqual(
      moved,
    );
    expect(
      topicMastery(
        topic("legacy", "math", { mastery: undefined, confidence: 4 }),
      ),
    ).toBe(75);
  });
});

import { describe, expect, it } from "vitest";
import { demoPlanner, emptyPlanner } from "./demo";
import { getMetrics } from "./metrics";
import {
  decodeWorkspace,
  loadWorkspace,
  newWorkspace,
  saveWorkspace,
  STORAGE_KEY,
} from "./storage";

const clock = { today: "2026-05-12", nowMinute: 630 };
describe("workspace data and derived statistics", () => {
  it("starts with an editable sample and a separate blank personal plan", () => {
    const saved = newWorkspace(clock);
    expect(saved.demo.subjects.map((s) => s.name)).toEqual([
      "Mathematics",
      "Physics",
      "Chemistry",
      "Biology",
    ]);
    expect(saved.personal).toEqual(emptyPlanner());
    expect(decodeWorkspace(JSON.stringify(saved))).toEqual(saved);
  });
  it("rejects damaged or incompatible saved data", () => {
    expect(() => decodeWorkspace("null")).toThrow();
    expect(() =>
      decodeWorkspace(JSON.stringify({ ...newWorkspace(clock), version: 99 })),
    ).toThrow();
    expect(() =>
      decodeWorkspace(JSON.stringify({ ...newWorkspace(clock), demo: {} })),
    ).toThrow();
  });
  it("validates inactive planners and fields used when rendering later", () => {
    const saved = newWorkspace(clock);
    const activeSession = saved.demo.sessions[0];
    const damaged = [
      {
        ...saved,
        personal: {
          ...saved.personal,
          preferences: { ...saved.personal.preferences, sessionMinutes: -4 },
        },
      },
      {
        ...saved,
        demo: {
          ...saved.demo,
          sessions: [{ ...activeSession, id: undefined, minutesDone: null }],
        },
      },
      { ...saved, demo: { ...saved.demo, revisions: [null] } },
    ];
    for (const value of damaged)
      expect(() => loadWorkspace(JSON.stringify(value), clock)).toThrow(
        "Unrecognised planner format",
      );
  });
  it("rejects inconsistent session history and keeps older history compatible", () => {
    const saved = newWorkspace(clock);
    const completed = saved.demo.sessions.find(
      (s) => s.status === "completed",
    )!;
    const personal = {
      ...saved.personal,
      subjects: saved.demo.subjects,
      topics: saved.demo.topics,
      sessions: [completed],
    };
    expect(
      decodeWorkspace(JSON.stringify({ ...saved, personal })).personal.sessions,
    ).toEqual([completed]);
    for (const change of [
      { topicId: "missing" },
      { subjectId: "missing" },
      { status: "planned", minutesDone: 5 },
      { status: "completed", minutesDone: 0 },
      { status: "partial", minutesDone: completed.end - completed.start },
      { masteryBefore: 110 },
      { confidenceBefore: 0 },
    ]) {
      expect(() =>
        decodeWorkspace(
          JSON.stringify({
            ...saved,
            personal: { ...personal, sessions: [{ ...completed, ...change }] },
          }),
        ),
      ).toThrow("Unrecognised planner format");
    }
  });
  it("keeps the latest saved snapshot when another tab has a stale version", () => {
    let writes = 0;
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writes++;
        store.set(key, value);
      },
    };
    const initial = newWorkspace(clock);
    const first = saveWorkspace(storage, initial, null);
    expect(first.saved).toBe(true);
    expect(saveWorkspace(storage, initial, null)).toEqual(first);
    const personal = saveWorkspace(
      storage,
      { ...initial, active: "personal" },
      first.raw,
    );
    expect(personal.saved).toBe(true);
    expect(saveWorkspace(storage, initial, first.raw)).toEqual({
      saved: false,
      raw: personal.raw,
    });
    expect(writes).toBe(2);
    expect(store.get(STORAGE_KEY)).toBe(personal.raw);
    store.clear();
    expect(saveWorkspace(storage, initial, personal.raw)).toEqual({
      saved: false,
      raw: null,
    });
    expect(store.has(STORAGE_KEY)).toBe(false);
  });
  it("uses logged minutes for lifetime totals and the local seven-day window", () => {
    const state = demoPlanner(clock);
    const metrics = getMetrics(state, clock.today);
    expect(metrics.week[0].date).toBe("2026-05-06");
    expect(metrics.week.at(-1)?.date).toBe(clock.today);
    const logged = state.sessions.filter(
      (s) => s.status === "partial" || s.status === "completed",
    );
    expect(metrics.completedMinutes).toBe(
      logged.reduce((sum, s) => sum + s.minutesDone, 0),
    );
    expect(metrics.weekMinutes).toBe(
      logged
        .filter((s) => s.date >= "2026-05-06")
        .reduce((sum, s) => sum + s.minutesDone, 0),
    );
    expect(metrics.remaining).toBeGreaterThan(0);
  });
  it("keeps historical samples in the past and scheduled activities before exams", () => {
    for (const nowMinute of [0, 144, 630, 1439]) {
      const state = demoPlanner({ ...clock, nowMinute });
      expect(
        state.sessions
          .filter((s) => s.status === "completed" && s.date === clock.today)
          .every((s) => s.end <= nowMinute),
      ).toBe(true);
      expect(
        state.sessions
          .filter((s) => s.status === "planned")
          .every(
            (s) =>
              s.date <
              state.subjects.find((v) => v.id === s.subjectId)!.examDate,
          ),
      ).toBe(true);
    }
  });
});

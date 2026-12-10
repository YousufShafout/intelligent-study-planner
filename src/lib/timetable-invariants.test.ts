import { describe, expect, it } from "vitest";
import { addDays, generatePlan, recordOutcome } from "./engine";
import { emptyPlanner } from "./demo";
import type { PlannerState, Session } from "./model";

const dates = ["2026-12-27", "2028-02-26", "2026-03-06", "2026-10-30"];
function scenario(seed: number) {
  let n = seed;
  const random = (limit: number) => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * limit);
  };
  const today = dates[seed % dates.length];
  const state = emptyPlanner();
  state.preferences = {
    availability: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      start: 8 * 60 + random(120),
      end: 18 * 60 + random(120),
    })),
    preferredStart: 12 * 60 + random(60),
    preferredEnd: 16 * 60,
    sessionMinutes: 20 + random(31),
    maxDailyMinutes: 60 + random(121),
    breakMinutes: random(16),
    restDays: [random(7)],
  };
  state.commitments = [
    {
      id: "meal",
      title: "Lunch",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      start: 720,
      end: 765,
    },
    {
      id: "class",
      title: "Classes",
      weekdays: [1, 2, 3, 4, 5],
      start: 510,
      end: 690,
    },
    {
      id: "club",
      title: "Club meeting",
      date: addDays(today, 2),
      weekdays: [],
      start: 800,
      end: 920,
    },
  ];
  for (let i = 0; i < 3; i++) {
    const id = "s" + i;
    state.subjects.push({
      id,
      name: id,
      color: "#76538c",
      examDate: addDays(today, 2 + random(18)),
      target: 80,
      priority: 1 + random(5),
    });
    for (let j = 0; j < 3; j++) {
      const tid = id + "t" + j;
      state.topics.push({
        id: tid,
        subjectId: id,
        name: tid,
        importance: 1 + random(5),
        confidence: 2 + random(3),
        mastery: random(90),
        estimatedMinutes: 5 + random(160),
        prerequisiteIds: j && random(2) === 0 ? [id + "t0"] : [],
      });
    }
  }
  return { state, options: { today, nowMinute: 9 * 60 + random(180) } };
}
function verify(state: PlannerState, today: string, nowMinute: number) {
  const { sessions, subjects, topics, preferences: p, commitments } = state;
  const byDay = new Map<string, Session[]>();
  expect(new Set(sessions.map((s) => s.id)).size).toBe(sessions.length);
  for (const s of sessions.filter((s) => s.status === "planned")) {
    const day = new Date(s.date + "T12:00:00Z").getUTCDay();
    const subject = subjects.find((v) => v.id === s.subjectId)!;
    expect(s.date >= today && s.date < subject.examDate).toBe(true);
    if (s.date === today) expect(s.start).toBeGreaterThanOrEqual(nowMinute);
    expect(p.restDays).not.toContain(day);
    expect(
      p.availability.some(
        (w) => w.weekday === day && w.start <= s.start && s.end <= w.end,
      ),
    ).toBe(true);
    expect(
      commitments.some(
        (c) =>
          (c.date ? c.date === s.date : c.weekdays.includes(day)) &&
          c.start < s.end &&
          c.end > s.start,
      ),
    ).toBe(false);
    expect(s.end).toBeGreaterThan(s.start);
    const items = byDay.get(s.date) ?? [];
    items.push(s);
    byDay.set(s.date, items);
    const topic = topics.find((t) => t.id === s.topicId)!;
    for (const prerequisite of topic.prerequisiteIds) {
      const base = topics.find((t) => t.id === prerequisite)!;
      if (base.mastery! >= 75) continue;
      const earlier = sessions.filter(
        (v) =>
          v.topicId === prerequisite &&
          (v.date < s.date || (v.date === s.date && v.end <= s.start)) &&
          ["learn", "practice"].includes(v.kind),
      );
      const covered = earlier.reduce(
        (sum, v) =>
          sum + (v.status === "planned" ? v.end - v.start : v.minutesDone),
        0,
      );
      expect(covered).toBeGreaterThanOrEqual(base.estimatedMinutes);
    }
  }
  for (const items of byDay.values()) {
    const ordered = items.sort((a, b) => a.start - b.start);
    for (let i = 1; i < ordered.length; i++)
      expect(ordered[i].start - ordered[i - 1].end).toBeGreaterThanOrEqual(
        p.breakMinutes,
      );
    expect(
      ordered.reduce((sum, s) => sum + s.end - s.start, 0),
    ).toBeLessThanOrEqual(p.maxDailyMinutes);
  }
}
describe("generated timetable invariants", () => {
  it("preserves deadlines, dependencies, availability and history in 60 reproducible student calendars", () => {
    for (let seed = 1; seed <= 60; seed++) {
      try {
        const { state, options } = scenario(seed);
        const result = generatePlan(state, options).state;
        verify(result, options.today, options.nowMinute);
        expect(generatePlan(result, options).state.sessions).toEqual(
          result.sessions,
        );
        const first = result.sessions.find((s) => s.date === options.today);
        if (!first) continue;
        const logged = recordOutcome(
          result,
          first.id,
          { status: "missed" },
          { ...options, nowMinute: first.end },
        ).state;
        expect(logged.sessions.find((s) => s.id === first.id)?.status).toBe(
          "missed",
        );
        verify(logged, options.today, first.end);
      } catch (error) {
        throw new Error("Timetable scenario seed " + seed, { cause: error });
      }
    }
  });
});

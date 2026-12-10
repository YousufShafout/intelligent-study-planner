import { addDays, generatePlan } from "./engine";
import {
  defaultPreferences,
  type PlannerState,
  type PlanOptions,
  type Session,
  type Subject,
  type Topic,
} from "./model";

export function emptyPlanner(): PlannerState {
  return {
    subjects: [],
    topics: [],
    preferences: defaultPreferences(),
    commitments: [],
    sessions: [],
    revisions: [],
  };
}

const subjectSeeds = [
  ["math", "Mathematics", "#8b79c4", 12, 85],
  ["physics", "Physics", "#5786ae", 19, 80],
  ["chem", "Chemistry", "#bc855c", 26, 80],
  ["bio", "Biology", "#609b82", 33, 85],
] as const;

const topicSeeds = [
  ["math", "Differentiation", 74, 150],
  ["math", "Integration by substitution", 48, 240],
  ["math", "Trigonometric identities", 67, 200],
  ["physics", "Electric fields", 58, 220],
  ["physics", "Circular motion", 71, 170],
  ["physics", "Gravitational potential", 52, 200],
  ["chem", "Reaction kinetics", 64, 180],
  ["chem", "Chemical equilibria", 57, 170],
  ["chem", "Organic synthesis", 65, 190],
  ["bio", "Cell membranes", 78, 160],
  ["bio", "Gene expression", 54, 210],
  ["bio", "Respiration", 67, 180],
] as const;

export function demoPlanner(options: PlanOptions): PlannerState {
  const state = emptyPlanner();
  const subjects: Subject[] = subjectSeeds.map(
    ([id, name, color, offset, target], i) => ({
      id,
      name,
      color,
      examDate: addDays(options.today, offset),
      priority: i === 0 ? 5 : 3,
      target,
      targetGrade: i === 0 ? "A*" : "A",
    }),
  );
  const topics: Topic[] = topicSeeds.map(
    ([subjectId, name, mastery, estimatedMinutes], i) => ({
      id: "topic-" + i,
      subjectId,
      name,
      mastery,
      estimatedMinutes,
      confidence: Math.max(1, Math.round(mastery / 20)),
      importance: i === 1 ? 5 : 3,
      prerequisiteIds: i === 5 ? ["topic-4"] : [],
    }),
  );
  const sessions: Session[] = [];
  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const count =
      daysAgo === 0
        ? Math.min(
            2,
            Math.max(0, Math.floor(((options.nowMinute ?? 0) - 555) / 55) + 1),
          )
        : [2, 3, 1, 2, 0, 2, 3][daysAgo % 7];
    for (let index = 0; index < count; index++) {
      const topic = topics[(daysAgo * 3 + index * 4) % topics.length];
      const start = 510 + index * 55;
      const partial = daysAgo % 5 === 3 && index === 1;
      sessions.push({
        id: "history-" + daysAgo + "-" + index,
        date: addDays(options.today, -daysAgo),
        start,
        end: start + 45,
        subjectId: topic.subjectId,
        topicId: topic.id,
        kind: index === 1 ? "recall" : "practice",
        status: partial ? "partial" : "completed",
        minutesDone: partial ? 25 : 45,
        locked: false,
        reason: "Sample study history from the A-Level workspace.",
        confidence: topic.confidence,
        masteryAfter: Math.max(20, topic.mastery! - Math.round(daysAgo * 0.8)),
        score: Math.max(20, topic.mastery! - daysAgo),
        feedback: partial ? "hard" : "okay",
      });
    }
  }
  state.subjects = subjects;
  state.topics = topics;
  state.sessions = sessions;
  state.preferences = {
    ...state.preferences,
    preferredStart: 510,
    preferredEnd: 1275,
    maxDailyMinutes: 180,
    sessionMinutes: 45,
    availability: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      start: 510,
      end: 1275,
    })),
  };
  state.commitments = [
    {
      id: "school",
      title: "Classes",
      weekdays: [1, 2, 3, 4, 5],
      start: 690,
      end: 915,
    },
    { id: "lunch", title: "Lunch", weekdays: [0, 6], start: 750, end: 795 },
    {
      id: "dinner",
      title: "Dinner",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      start: 1095,
      end: 1140,
    },
  ];
  return generatePlan(state, options).state;
}

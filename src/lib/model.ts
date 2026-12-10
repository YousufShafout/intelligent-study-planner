/** Local calendar dates are YYYY-MM-DD. Times are integer minutes from local midnight. */
export type LocalDate = string;
export type SessionKind =
  "learn" | "practice" | "recall" | "revision" | "past-paper";
export type SessionStatus =
  "planned" | "completed" | "partial" | "missed" | "postponed";
export type Feedback = "easy" | "okay" | "hard";

export interface Subject {
  id: string;
  name: string;
  color: string;
  examDate: LocalDate;
  priority: number; // 1–5
  target: number; // percentage
  targetGrade?: string;
}

export interface Topic {
  id: string;
  subjectId: string;
  name: string;
  confidence: number; // 1–5
  mastery?: number; // demonstrated understanding, 0–100
  estimatedMinutes: number; // total initial study workload
  importance: number; // 1–5
  prerequisiteIds: string[];
}

export interface TimeWindow {
  start: number;
  end: number;
}
export interface Availability extends TimeWindow {
  weekday: number;
} // Sunday = 0
export interface Preferences {
  availability: Availability[];
  preferredStart: number;
  preferredEnd: number;
  sessionMinutes: number;
  breakMinutes: number;
  maxDailyMinutes: number;
  restDays: number[];
}
export interface Commitment extends TimeWindow {
  id: string;
  title: string;
  weekdays: number[];
  date?: LocalDate; // when set, overrides weekdays
}
export interface Session extends TimeWindow {
  id: string;
  date: LocalDate;
  subjectId: string;
  topicId: string;
  kind: SessionKind;
  status: SessionStatus;
  locked: boolean;
  minutesDone: number;
  reason: string;
  feedback?: Feedback;
  confidence?: number;
  score?: number; // practice result, 0–100
  masteryBefore?: number; // starting estimate for chronological outcome replay
  confidenceBefore?: number;
  masteryAfter?: number; // snapshot after this session's recorded outcome
  notes?: string;
  postponeUntil?: LocalDate;
}
export interface PlanRevision {
  date: LocalDate;
  summary: string;
}
export interface PlannerState {
  subjects: Subject[];
  topics: Topic[];
  preferences: Preferences;
  commitments: Commitment[];
  sessions: Session[];
  revisions: PlanRevision[];
}
export interface PlanOptions {
  today: LocalDate;
  nowMinute?: number;
  days?: number;
}
export interface PlanResult {
  state: PlannerState;
  warnings: string[];
}
export interface Outcome {
  status: Exclude<SessionStatus, "planned">;
  minutesDone?: number;
  feedback?: Feedback;
  confidence?: number;
  score?: number;
  notes?: string;
  postponeUntil?: LocalDate;
}
export type SessionEdit = Partial<
  Pick<
    Session,
    "date" | "start" | "end" | "locked" | "kind" | "topicId" | "notes"
  >
>;

export const kindLabels: Record<SessionKind, string> = {
  learn: "Learning",
  practice: "Practice",
  recall: "Active recall",
  revision: "Revision",
  "past-paper": "Past paper",
};

export function topicMastery(topic: Topic): number {
  return topic.mastery ?? (topic.confidence - 1) * 25;
}

export function defaultPreferences(): Preferences {
  return {
    availability: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      start: 960,
      end: 1200,
    })),
    preferredStart: 960,
    preferredEnd: 1140,
    sessionMinutes: 40,
    breakMinutes: 10,
    maxDailyMinutes: 120,
    restDays: [],
  };
}

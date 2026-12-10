import { demoPlanner, emptyPlanner } from "./demo";
import { generatePlan } from "./engine";
import {
  kindLabels,
  type PlannerState,
  type PlanOptions,
  type Session,
  type Subject,
  type Topic,
} from "./model";

export const STORAGE_KEY = "folio.planner.v1";
export const THEME_KEY = "folio.theme.v1";
export type WorkspaceKind = "demo" | "personal";
export type WorkspaceSaveStatus = "saved" | "temporary" | "conflict";
export interface SavedWorkspace {
  version: 1;
  active: WorkspaceKind;
  personalReady: boolean;
  demo: PlannerState;
  personal: PlannerState;
}
export function newWorkspace(options: PlanOptions): SavedWorkspace {
  return {
    version: 1,
    active: "demo",
    personalReady: false,
    demo: demoPlanner(options),
    personal: emptyPlanner(),
  };
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}
function date(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
function text(value: unknown): value is string {
  return typeof value === "string";
}
function optionalText(value: unknown): boolean {
  return value === undefined || text(value);
}
function time(start: unknown, end: unknown): boolean {
  return (
    typeof start === "number" &&
    integer(start, 0, 1439) &&
    integer(end, start + 1, 1440)
  );
}
function weekday(value: unknown) {
  return integer(value, 0, 6);
}
function subject(value: unknown): value is Subject {
  return (
    record(value) &&
    text(value.id) &&
    text(value.name) &&
    text(value.color) &&
    date(value.examDate) &&
    integer(value.priority, 1, 5) &&
    integer(value.target, 0, 100) &&
    optionalText(value.targetGrade)
  );
}
function topic(value: unknown): value is Topic {
  return (
    record(value) &&
    text(value.id) &&
    text(value.subjectId) &&
    text(value.name) &&
    integer(value.confidence, 1, 5) &&
    integer(value.estimatedMinutes, 1) &&
    integer(value.importance, 1, 5) &&
    (value.mastery === undefined || integer(value.mastery, 0, 100)) &&
    Array.isArray(value.prerequisiteIds) &&
    value.prerequisiteIds.every(text)
  );
}
const sessionStatuses = [
  "planned",
  "completed",
  "partial",
  "missed",
  "postponed",
];
const sessionFeedback = ["easy", "okay", "hard"];
function validStudyMinutes(value: Record<string, unknown>) {
  if (value.status !== "completed" && value.status !== "partial")
    return value.minutesDone === 0;

  if (typeof value.start !== "number" || typeof value.end !== "number")
    return false;
  const length = value.end - value.start;
  return integer(
    value.minutesDone,
    1,
    value.status === "partial" ? length - 1 : length,
  );
}
function session(value: unknown): value is Session {
  return (
    record(value) &&
    text(value.id) &&
    text(value.subjectId) &&
    text(value.topicId) &&
    date(value.date) &&
    time(value.start, value.end) &&
    text(value.kind) &&
    Object.hasOwn(kindLabels, value.kind) &&
    text(value.status) &&
    sessionStatuses.includes(value.status) &&
    typeof value.locked === "boolean" &&
    validStudyMinutes(value) &&
    text(value.reason) &&
    optionalText(value.notes) &&
    (value.feedback === undefined ||
      (text(value.feedback) && sessionFeedback.includes(value.feedback))) &&
    (value.confidence === undefined || integer(value.confidence, 1, 5)) &&
    (value.score === undefined || integer(value.score, 0, 100)) &&
    (value.masteryBefore === undefined ||
      integer(value.masteryBefore, 0, 100)) &&
    (value.confidenceBefore === undefined ||
      integer(value.confidenceBefore, 1, 5)) &&
    (value.masteryAfter === undefined || integer(value.masteryAfter, 0, 100)) &&
    (value.postponeUntil === undefined || date(value.postponeUntil))
  );
}
function commitment(value: unknown) {
  return (
    record(value) &&
    text(value.id) &&
    text(value.title) &&
    time(value.start, value.end) &&
    (value.date === undefined || date(value.date)) &&
    Array.isArray(value.weekdays) &&
    value.weekdays.every(weekday)
  );
}
function preferences(value: unknown) {
  return (
    record(value) &&
    time(value.preferredStart, value.preferredEnd) &&
    integer(value.sessionMinutes, 1, 1440) &&
    integer(value.breakMinutes, 0, 1440) &&
    integer(value.maxDailyMinutes, 0, 1440) &&
    Array.isArray(value.restDays) &&
    value.restDays.every(weekday) &&
    Array.isArray(value.availability) &&
    value.availability.every(
      (window: unknown) =>
        record(window) &&
        weekday(window.weekday) &&
        time(window.start, window.end),
    )
  );
}
function hasPlannerShape(value: unknown): value is PlannerState {
  if (!(
    record(value) &&
    Array.isArray(value.subjects) &&
    value.subjects.every(subject) &&
    Array.isArray(value.topics) &&
    value.topics.every(topic) &&
    Array.isArray(value.sessions) &&
    value.sessions.every(session) &&
    Array.isArray(value.commitments) &&
    value.commitments.every(commitment) &&
    Array.isArray(value.revisions) &&
    value.revisions.every(
      (revision: unknown) =>
        record(revision) && date(revision.date) && text(revision.summary),
    ) &&
    preferences(value.preferences)
  ))
    return false;

  const subjectIds = new Set(value.subjects.map((subject) => subject.id));
  const topics = new Map(value.topics.map((topic) => [topic.id, topic]));
  const sessionIds = new Set(value.sessions.map((session) => session.id));
  return (
    subjectIds.size === value.subjects.length &&
    topics.size === value.topics.length &&
    sessionIds.size === value.sessions.length &&
    value.topics.every((topic) => subjectIds.has(topic.subjectId)) &&
    value.sessions.every(
      (session) => topics.get(session.topicId)?.subjectId === session.subjectId,
    )
  );
}
export function decodeWorkspace(raw: string): SavedWorkspace {
  const value = JSON.parse(raw);
  if (
    value?.version !== 1 ||
    !["demo", "personal"].includes(value.active) ||
    typeof value.personalReady !== "boolean" ||
    !hasPlannerShape(value.demo) ||
    !hasPlannerShape(value.personal)
  )
    throw new Error("Unrecognised planner format");
  return value;
}
export function loadWorkspace(raw: string | null, options: PlanOptions) {
  if (raw === null) return newWorkspace(options);
  const saved = decodeWorkspace(raw);
  return {
    ...saved,
    [saved.active]: generatePlan(saved[saved.active], options).state,
  };
}
export function saveWorkspace(
  storage: Pick<Storage, "getItem" | "setItem">,
  value: SavedWorkspace,
  expectedRaw: string | null,
): { saved: true; raw: string } | { saved: false; raw: string | null } {
  const latestRaw = storage.getItem(STORAGE_KEY);
  const raw = JSON.stringify(value);
  if (latestRaw === raw) return { saved: true, raw };
  if (latestRaw !== expectedRaw) return { saved: false, raw: latestRaw };
  storage.setItem(STORAGE_KEY, raw);
  return { saved: true, raw };
}

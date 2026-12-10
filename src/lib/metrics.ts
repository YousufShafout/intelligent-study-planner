import { addDays, getRemainingMinutesByTopic, localDate } from "./engine";
import {
  topicMastery,
  type PlannerState,
  type Session,
  type Topic,
} from "./model";

const weekdayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short" });

export function dateObject(date: string) {
  return new Date(date + "T12:00:00");
}
export function dayDistance(from: string, to: string) {
  return Math.round(
    (Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) /
      86400000,
  );
}
export function timeLabel(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60),
    rest = Math.round(minutes % 60);
  return hours
    ? [hours + "h", rest ? rest + "m" : ""].filter(Boolean).join(" ")
    : rest + "m";
}
export function clockOptions(date = new Date()) {
  return {
    today: localDate(date),
    nowMinute: date.getHours() * 60 + date.getMinutes(),
  };
}
export function sortedSessions(sessions: Session[]) {
  return [...sessions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.start - b.start ||
      a.id.localeCompare(b.id),
  );
}
export function getMetrics(state: PlannerState, today: string) {
  const topicsBySubject = new Map<string, Topic[]>();
  const studiedBySubject = new Map<string, number>();
  const remainingByTopic = getRemainingMinutesByTopic(state);
  let overallMastery = 0;
  for (const topic of state.topics) {
    const topics = topicsBySubject.get(topic.subjectId);
    if (topics) topics.push(topic);
    else topicsBySubject.set(topic.subjectId, [topic]);
    overallMastery += topicMastery(topic);
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return {
      date,
      day: weekdayLabel.format(dateObject(date)),
      minutes: 0,
      planned: 0,
      completed: 0,
    };
  });
  const weekByDate = new Map(week.map((day) => [day.date, day]));
  for (const session of state.sessions) {
    studiedBySubject.set(
      session.subjectId,
      (studiedBySubject.get(session.subjectId) ?? 0) + session.minutesDone,
    );
    const day = weekByDate.get(session.date);
    if (day) {
      day.planned++;
      day.minutes += session.minutesDone;
      if (session.status === "completed") day.completed++;
    }
  }
  const bySubject = state.subjects.map((subject) => {
    const topics = topicsBySubject.get(subject.id) ?? [];
    const mastery = topics.length
      ? Math.round(
          topics.reduce((sum, t) => sum + topicMastery(t), 0) / topics.length,
        )
      : 0;
    return {
      subject,
      topics,
      mastery,
      remaining: topics.reduce(
        (sum, topic) => sum + (remainingByTopic.get(topic.id) ?? 0),
        0,
      ),
      studied: studiedBySubject.get(subject.id) ?? 0,
      days: dayDistance(today, subject.examDate),
    };
  });
  const ordered = sortedSessions(state.sessions);
  return {
    bySubject,
    week,
    ordered,
    weekMinutes: week.reduce((a, d) => a + d.minutes, 0),
    remaining: bySubject.reduce((a, s) => a + s.remaining, 0),
    completedMinutes: bySubject.reduce((a, s) => a + s.studied, 0),
    mastery: state.topics.length
      ? Math.round(overallMastery / state.topics.length)
      : 0,
  };
}

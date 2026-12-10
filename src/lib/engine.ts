import {
  kindLabels,
  topicMastery,
  type Commitment,
  type LocalDate,
  type Outcome,
  type PlannerState,
  type PlanOptions,
  type PlanResult,
  type Preferences,
  type Session,
  type SessionEdit,
  type SessionKind,
  type Subject,
  type TimeWindow,
  type Topic,
} from "./model";

const DAY = 86_400_000;
const RECALL_DAYS = [1, 3, 7, 14];
const dayNumber = (date: LocalDate) => Date.parse(date + "T00:00:00Z") / DAY;
const FIRST_DAY = dayNumber("0001-01-01");
const LAST_DAY = dayNumber("9999-12-31");
const weekday = (date: LocalDate) =>
  new Date(dayNumber(date) * DAY).getUTCDay();
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const duration = (window: TimeWindow) => window.end - window.start;
const byTime = (a: Session, b: Session) =>
  a.date.localeCompare(b.date) || a.start - b.start || a.id.localeCompare(b.id);
const initialStudy = (s: Session) =>
  s.kind === "learn" || s.kind === "practice";
const studied = (s: Session) =>
  s.status === "completed" || s.status === "partial";
const occupies = (s: Session) => s.status === "planned" || studied(s);
const validInteger = (v: number, min: number, max: number) =>
  Number.isInteger(v) && v >= min && v <= max;
const validTime = (s: TimeWindow) =>
  validInteger(s.start, 0, 1439) && validInteger(s.end, s.start + 1, 1440);
const overlaps = (a: TimeWindow, b: TimeWindow) =>
  a.start < b.end && b.start < a.end;
const reserved = (s: Session) =>
  s.status === "planned" ? duration(s) : s.minutesDone;

export function localDate(date = new Date()): LocalDate {
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    String(date.getFullYear()).padStart(4, "0"),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
}
export function addDays(date: LocalDate, days: number): LocalDate {
  const shifted = clamp(dayNumber(date) + days, FIRST_DAY, LAST_DAY);
  return new Date(shifted * DAY).toISOString().slice(0, 10);
}
function validDate(date: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(dayNumber(date)) &&
    addDays(date, 0) === date
  );
}
function checkOptions(options: PlanOptions) {
  if (
    !validDate(options.today) ||
    !validInteger(options.nowMinute ?? 0, 0, 1440)
  ) {
    throw new Error("Choose a valid local date and time.");
  }
  if (!validInteger(options.days ?? 14, 1, 366))
    throw new Error("Choose a planning horizon of 1 to 366 days.");
}
function checkPreferences(p: Preferences) {
  if (
    !validInteger(p.sessionMinutes, 1, 1440) ||
    !validInteger(p.breakMinutes, 0, 1440) ||
    !validInteger(p.maxDailyMinutes, 0, 1440) ||
    !validTime({ start: p.preferredStart, end: p.preferredEnd }) ||
    p.availability.some((w) => !validInteger(w.weekday, 0, 6) || !validTime(w))
  ) {
    throw new Error(
      "Check the study windows, daily limit, session length and breaks in your availability settings.",
    );
  }
}
function activeCommitment(item: Commitment, date: LocalDate) {
  return item.date ? item.date === date : item.weekdays.includes(weekday(date));
}
function windows(p: Preferences, date: LocalDate): TimeWindow[] {
  const day = weekday(date);
  if (p.restDays.includes(day)) return [];
  const merged: TimeWindow[] = [];
  for (const item of p.availability
    .filter((w) => w.weekday === day)
    .sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && last.end >= item.start) last.end = Math.max(last.end, item.end);
    else merged.push({ start: item.start, end: item.end });
  }
  return merged;
}
function subtract(open: TimeWindow[], block: TimeWindow): TimeWindow[] {
  return open.flatMap((w) => {
    if (!overlaps(w, block)) return [w];
    const result = [];
    if (w.start < block.start)
      result.push({ start: w.start, end: block.start });
    if (w.end > block.end) result.push({ start: block.end, end: w.end });
    return result;
  });
}
function buffered(w: TimeWindow, rest: number): TimeWindow {
  return { start: w.start - rest, end: w.end + rest };
}
function slotsForDay(
  state: PlannerState,
  date: LocalDate,
  earliest: number,
  calendar: Map<LocalDate, Session[]>,
): TimeWindow[] {
  const p = state.preferences;
  let open = subtract(windows(p, date), { start: -1, end: earliest });
  for (const item of state.commitments.filter((c) => activeCommitment(c, date)))
    open = subtract(open, item);
  let budget = p.maxDailyMinutes;
  for (const s of calendar.get(date) ?? []) {
    if (s.status === "missed") open = subtract(open, s);
    else if (occupies(s)) {
      open = subtract(open, buffered(s, p.breakMinutes));
      budget -= reserved(s);
    }
  }
  if (p.breakMinutes) {
    for (const offset of [-1, 1]) {
      const adjacent = addDays(date, offset);
      if (adjacent === date) continue;
      for (const s of calendar.get(adjacent) ?? []) {
        if (occupies(s))
          open = subtract(
            open,
            buffered(
              {
                start: s.start + offset * 1440,
                end: s.end + offset * 1440,
              },
              p.breakMinutes,
            ),
          );
      }
    }
  }
  const slots: TimeWindow[] = [];
  const minBlock = Math.min(10, p.sessionMinutes);
  while (budget >= minBlock) {
    const choices = open
      .filter((w) => duration(w) >= minBlock)
      .map((w) => {
        // Pack the usable study minutes first. Centering a single block on
        // preferred hours can otherwise strand minutes on both sides.
        const maxBlocks = Math.min(
          Math.floor(budget / minBlock),
          Math.floor(
            (duration(w) + p.breakMinutes) / (minBlock + p.breakMinutes),
          ),
        );
        const full = Math.min(
          maxBlocks,
          Math.ceil(budget / p.sessionMinutes),
          Math.floor(
            (duration(w) + p.breakMinutes) /
              (p.sessionMinutes + p.breakMinutes),
          ),
        );
        const capacity = (count: number) =>
          Math.min(
            budget,
            count * p.sessionMinutes,
            duration(w) - (count - 1) * p.breakMinutes,
          );
        const count =
          full < maxBlocks && capacity(full + 1) > capacity(full)
            ? full + 1
            : full;
        const study = capacity(count);
        const length = Math.min(
          p.sessionMinutes,
          study - (count - 1) * minBlock,
        );
        const span = study + (count - 1) * p.breakMinutes;
        const start = clamp(p.preferredStart, w.start, w.end - span);
        const end = start + length;
        const preferred = Math.max(
          0,
          Math.min(end, p.preferredEnd) - Math.max(start, p.preferredStart),
        );
        // Outside preferred hours, start at the earliest available time.
        return { start: preferred ? start : w.start, length, preferred };
      });
    choices.sort(
      (a, b) =>
        b.length - a.length || b.preferred - a.preferred || a.start - b.start,
    );
    const choice = choices[0];
    if (!choice) break;
    const slot = { start: choice.start, end: choice.start + choice.length };
    slots.push(slot);
    open = subtract(open, buffered(slot, p.breakMinutes));
    budget -= choice.length;
  }
  return slots.sort((a, b) => a.start - b.start);
}
function sessionsByDate(sessions: Session[]) {
  const days = new Map<LocalDate, Session[]>();
  for (const s of sessions) {
    const list = days.get(s.date);
    if (list) list.push(s);
    else days.set(s.date, [s]);
  }
  return days;
}
function workFrom(entries: Session[], topicId: string): number {
  return entries.reduce(
    (sum, s) =>
      sum +
      (s.topicId === topicId && initialStudy(s) && occupies(s)
        ? reserved(s)
        : 0),
    0,
  );
}
export function remainingMinutes(state: PlannerState, topicId: string): number {
  const topic = state.topics.find((t) => t.id === topicId);
  return topic
    ? Math.max(
        0,
        topic.estimatedMinutes -
          workFrom(state.sessions.filter(studied), topicId),
      )
    : 0;
}
export function getRemainingMinutesByTopic(
  state: PlannerState,
): Map<string, number> {
  const remaining = new Map(
    state.topics.map((t) => [t.id, t.estimatedMinutes]),
  );
  for (const s of state.sessions) {
    const minutes = remaining.get(s.topicId);
    if (minutes !== undefined && studied(s) && initialStudy(s))
      remaining.set(s.topicId, Math.max(0, minutes - s.minutesDone));
  }
  return remaining;
}
function prerequisitesMet(
  topic: Topic,
  topics: Topic[],
  prior: Session[],
): boolean {
  return topic.prerequisiteIds.every((id) => {
    const base = topics.find((t) => t.id === id);
    return (
      !!base &&
      (topicMastery(base) >= 75 || workFrom(prior, id) >= base.estimatedMinutes)
    );
  });
}
function validatePlacement(
  state: PlannerState,
  s: Session,
  peers: Session[],
  options: PlanOptions,
): string | undefined {
  const topic = state.topics.find((t) => t.id === s.topicId);
  const subject = state.subjects.find((item) => item.id === topic?.subjectId);
  if (!topic || !subject) return "Choose an existing subject and topic.";
  if (!validDate(s.date) || !validTime(s))
    return "Enter a valid date, start time and end time.";
  if (
    s.date < options.today ||
    (s.date === options.today && s.start < (options.nowMinute ?? 0))
  )
    return "Choose a study time that is still ahead.";
  if (s.date >= subject.examDate) return "Choose a study day before the exam.";
  if (
    !windows(state.preferences, s.date).some(
      (w) => w.start <= s.start && s.end <= w.end,
    )
  )
    return "Choose a time inside your availability on a study day.";
  if (
    state.commitments.some((c) => activeCommitment(c, s.date) && overlaps(c, s))
  )
    return "This time overlaps a commitment.";
  const day = peers.filter((p) => p.date === s.date && occupies(p));
  if (
    peers.some(
      (p) => p.date === s.date && p.status === "missed" && overlaps(p, s),
    )
  )
    return "This time was already recorded as missed.";
  const yesterday = addDays(s.date, -1),
    tomorrow = addDays(s.date, 1);
  if (
    peers.some((p) => {
      if (!occupies(p) || p.date < yesterday || p.date > tomorrow) return false;
      const offset = p.date < s.date ? -1440 : p.date > s.date ? 1440 : 0;
      return overlaps(
        buffered(
          { start: p.start + offset, end: p.end + offset },
          state.preferences.breakMinutes,
        ),
        s,
      );
    })
  )
    return "Leave room for the other session and its break.";
  if (
    day.reduce((sum, p) => sum + reserved(p), duration(s)) >
    state.preferences.maxDailyMinutes
  )
    return "This would exceed your daily study limit.";
  const prior = peers.filter(
    (p) => p.date < s.date || (p.date === s.date && p.end <= s.start),
  );
  if (!prerequisitesMet(topic, state.topics, prior))
    return "Schedule the prerequisite topic first.";
  if (
    peers.some(
      (p) =>
        p.topicId === s.topicId &&
        p.status === "postponed" &&
        p.postponeUntil &&
        p.postponeUntil > s.date,
    )
  )
    return "This topic is postponed until a later date.";
}

interface Candidate {
  topic: Topic;
  subject: Subject;
  kind: SessionKind;
  score: number;
  reason: string;
  remaining: number;
}
interface Exposure {
  latest: Session;
  todayCount: number;
  work: number;
  recalls: number;
  outcome?: Session;
  lastRecall?: Session;
  revision?: Session;
}
function reserveWork(
  booked: Map<string, number>,
  s: Session,
  deadline?: LocalDate,
) {
  if (deadline && initialStudy(s) && occupies(s) && s.date < deadline)
    booked.set(s.topicId, (booked.get(s.topicId) ?? 0) + reserved(s));
}
function planningHistory(state: PlannerState, kept: Session[]) {
  const subjects = new Map(state.subjects.map((s) => [s.id, s]));
  const topics = new Map(state.topics.map((t) => [t.id, t]));
  const booked = new Map<string, number>();
  const postponed = new Map<string, string>();
  const exposures = new Map<string, Exposure>();
  const papers = new Map<string, Session>();
  const protectedDays = new Map<string, Set<LocalDate>>();
  const protectedReviews = new Map<string, LocalDate[]>();
  const fixed = kept
    .filter(occupies)
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.end - b.end || byTime(a, b),
    );
  let position = 0;
  let last: Session | undefined;
  function reserve(s: Session) {
    reserveWork(booked, s, subjects.get(s.subjectId)?.examDate);
  }
  function observe(s: Session) {
    const current = exposures.get(s.topicId) ?? {
      latest: s,
      todayCount: 0,
      work: 0,
      recalls: 0,
    };
    current.todayCount =
      current.latest.date === s.date ? current.todayCount + 1 : 1;
    if (byTime(current.latest, s) <= 0) current.latest = s;
    if (studied(s) && (!current.outcome || byTime(current.outcome, s) <= 0))
      current.outcome = s;
    if (initialStudy(s)) current.work += reserved(s);
    if (s.kind === "recall") {
      current.recalls++;
      current.lastRecall = s;
    }
    if (s.kind === "revision") current.revision = s;
    if (s.kind === "past-paper") papers.set(s.subjectId, s);
    if (!last || byTime(last, s) <= 0) last = s;
    exposures.set(s.topicId, current);
  }
  for (const s of kept) {
    reserve(s);
    if (
      s.status === "postponed" &&
      s.postponeUntil &&
      s.postponeUntil > (postponed.get(s.topicId) ?? "")
    )
      postponed.set(s.topicId, s.postponeUntil);
    if (s.status === "planned") {
      const dates = protectedDays.get(s.topicId) ?? new Set<LocalDate>();
      dates.add(s.date);
      protectedDays.set(s.topicId, dates);
      if (!initialStudy(s)) {
        const key =
          s.kind + "/" + (s.kind === "past-paper" ? s.subjectId : s.topicId);
        const reviews = protectedReviews.get(key);
        if (reviews) reviews.push(s.date);
        else protectedReviews.set(key, [s.date]);
      }
    }
  }
  function advance(date: LocalDate, start: number) {
    while (position < fixed.length) {
      const next = fixed[position];
      if (next.date > date || (next.date === date && next.end > start)) break;
      observe(next);
      position++;
    }
    return last;
  }
  function fixedReviewSoon(
    kind: SessionKind,
    id: string,
    date: LocalDate,
    interval: number,
  ) {
    return protectedReviews
      .get(kind + "/" + id)
      ?.some(
        (day) => day >= date && dayNumber(day) - dayNumber(date) < interval,
      );
  }
  return {
    subjects,
    topics,
    booked,
    postponed,
    exposures,
    papers,
    protectedDays,
    fixedReviewSoon,
    reserve,
    observe,
    advance,
  };
}
function bestTopic(
  state: PlannerState,
  history: ReturnType<typeof planningHistory>,
  date: LocalDate,
  slot: TimeWindow,
  todayCapacity: number,
  capacityAtDate: Map<LocalDate, number>,
): Candidate | undefined {
  const last = history.advance(date, slot.start);
  const candidates: Candidate[] = [];
  const workDue = new Map<LocalDate, number>();
  const unallocated = new Map<string, number>();
  for (const topic of state.topics) {
    const subject = history.subjects.get(topic.subjectId);
    if (!subject || subject.examDate <= date) continue;
    const remaining = Math.max(
      0,
      topic.estimatedMinutes - (history.booked.get(topic.id) ?? 0),
    );
    if (remaining) {
      unallocated.set(topic.id, remaining);
      workDue.set(
        subject.examDate,
        (workDue.get(subject.examDate) ?? 0) + remaining,
      );
    }
    if (
      !topic.prerequisiteIds.every((id) => {
        const base = history.topics.get(id);
        return (
          base &&
          (topicMastery(base) >= 75 ||
            (history.exposures.get(id)?.work ?? 0) >= base.estimatedMinutes)
        );
      })
    )
      continue;
    if ((history.postponed.get(topic.id) ?? "") > date) continue;
    const exposure = history.exposures.get(topic.id);
    const latest = exposure?.latest;
    const outcome = exposure?.outcome;
    const daysLeft = dayNumber(subject.examDate) - dayNumber(date);
    const gap = Math.max(0, subject.target - topicMastery(topic));
    const daysSince = latest ? dayNumber(date) - dayNumber(latest.date) : 14;
    const struggling =
      outcome?.feedback === "hard" ||
      (outcome?.score !== undefined && outcome.score < subject.target);
    const recalls = exposure?.recalls ?? 0;
    const needsEarlierRecall =
      struggling &&
      outcome &&
      (!exposure?.lastRecall || byTime(exposure.lastRecall, outcome) <= 0);
    const recallInterval = needsEarlierRecall
      ? 1
      : RECALL_DAYS[Math.min(recalls, 3)];
    const base =
      54 / Math.sqrt(daysLeft) +
      gap * 0.35 +
      (6 - topic.confidence) * 2 +
      topic.importance * 4 +
      subject.priority * 5 +
      Math.min(14, remaining / 25) +
      Math.min(9, daysSince) +
      (struggling ? 9 : 0) -
      (last?.subjectId === subject.id ? 10 : 0) -
      (last?.topicId === topic.id ? 10 : 0) -
      (exposure?.latest.date === date ? exposure.todayCount : 0) * 6;
    const offer = (kind: SessionKind, bonus: number, reason: string) =>
      candidates.push({
        topic,
        subject,
        kind,
        score: base + bonus,
        reason,
        remaining,
      });
    if (remaining > 0) {
      const kind = latest || topicMastery(topic) >= 55 ? "practice" : "learn";
      const why = struggling
        ? "Your last study result put this topic back in focus."
        : gap > 0
          ? `Your mastery is ${topicMastery(topic)}% against a ${subject.target}% target.`
          : `You have ${Math.ceil(remaining)} minutes of initial study left.`;
      offer(
        kind,
        0,
        `${why} The exam is in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}.`,
      );
    }
    if (!latest || history.protectedDays.get(topic.id)?.has(date)) continue;
    if (
      daysSince >= recallInterval &&
      !history.fixedReviewSoon(
        "recall",
        topic.id,
        date,
        RECALL_DAYS[Math.min(recalls + 1, 3)],
      )
    )
      offer(
        "recall",
        13,
        `Retrieve this topic from memory after ${daysSince} ${daysSince === 1 ? "day" : "days"} since your last session.`,
      );
    const lastRevision = exposure?.revision;
    if (
      daysLeft <= 7 &&
      daysSince >= 1 &&
      !history.fixedReviewSoon("revision", topic.id, date, 3) &&
      (!lastRevision || dayNumber(date) - dayNumber(lastRevision.date) >= 3)
    ) {
      offer(
        "revision",
        17,
        `Revisit key ideas and previous mistakes with ${daysLeft} ${daysLeft === 1 ? "day" : "days"} before the exam.`,
      );
    }
    const latestPaper = history.papers.get(subject.id);
    if (
      daysLeft <= 4 &&
      duration(slot) >= 20 &&
      !history.fixedReviewSoon("past-paper", subject.id, date, 3) &&
      (!latestPaper || dayNumber(date) - dayNumber(latestPaper.date) >= 3)
    ) {
      offer(
        "past-paper",
        23,
        `Practise timed exam questions with ${daysLeft} ${daysLeft === 1 ? "day" : "days"} to go.`,
      );
    }
  }
  const ranked = candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.subject.examDate.localeCompare(b.subject.examDate) ||
      a.topic.id.localeCompare(b.topic.id),
  );
  if (!ranked.length) return;
  const afterToday = capacityAtDate.get(addDays(date, 1));
  let needed = 0;
  if (afterToday !== undefined) {
    for (const [deadline, minutes] of [...workDue].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      needed += minutes;
      const atDeadline = capacityAtDate.get(deadline);
      if (atDeadline === undefined) break;
      if (needed <= todayCapacity + atDeadline - afterToday - duration(slot))
        continue;
      // Protect initial work, including prerequisites of a nearer exam.
      const urgent = new Set<string>();
      function include(topic: Topic) {
        if (urgent.has(topic.id)) return;
        urgent.add(topic.id);
        for (const id of topic.prerequisiteIds) {
          const dependency = history.topics.get(id);
          if (dependency && topicMastery(dependency) < 75) include(dependency);
        }
      }
      for (const t of state.topics) {
        const exam = history.subjects.get(t.subjectId)?.examDate;
        if (unallocated.has(t.id) && exam && exam <= deadline) include(t);
      }
      const choice = ranked.find(
        (c) =>
          urgent.has(c.topic.id) &&
          (c.kind === "learn" || c.kind === "practice"),
      );
      if (choice)
        return {
          ...choice,
          reason:
            choice.subject.examDate <= deadline
              ? `Study time before your exam on ${choice.subject.examDate} is limited. This topic has ${choice.remaining} minutes of initial work left.`
              : `Cover this prerequisite in time for the exam on ${deadline}.`,
        };
    }
  }
  return ranked[0];
}

function revise(
  state: PlannerState,
  date: LocalDate,
  summary: string,
): PlannerState {
  return { ...state, revisions: [...state.revisions, { date, summary }] };
}
function planWarnings(
  state: PlannerState,
  options: PlanOptions,
  end: LocalDate,
): string[] {
  const warnings = new Set<string>();
  for (const s of state.sessions.filter(
    (s) => s.locked && s.status === "planned" && s.date >= options.today,
  )) {
    // A current session can legitimately have started before the clock time.
    const problem = validatePlacement(
      state,
      s,
      state.sessions.filter((other) => other.id !== s.id),
      { ...options, nowMinute: 0 },
    );
    if (problem) warnings.add(`Locked session on ${s.date}: ${problem}`);
  }
  const subjects = [...state.subjects].sort((a, b) =>
    a.examDate.localeCompare(b.examDate),
  );
  const days = sessionsByDate(state.sessions);
  const examDates = new Map(subjects.map((s) => [s.id, s.examDate]));
  const booked = new Map<string, number>();
  for (const s of state.sessions)
    reserveWork(booked, s, examDates.get(s.subjectId));
  const futureDeadlines = new Map<LocalDate, number>();
  const cutoff = addDays(end, 366);
  for (const subject of subjects) {
    const topics = state.topics.filter((t) => t.subjectId === subject.id);
    if (subject.examDate < options.today || topics.length === 0) continue;
    const unfinished = topics.reduce(
      (sum, t) =>
        sum + Math.max(0, t.estimatedMinutes - (booked.get(t.id) ?? 0)),
      0,
    );
    if (unfinished > 0 && subject.examDate <= end) {
      warnings.add(
        `${subject.name} has ${Math.ceil(unfinished)} minutes of initial study without a slot before the exam on ${subject.examDate}.`,
      );
    }
    if (subject.examDate > end && subject.examDate <= cutoff) {
      futureDeadlines.set(
        subject.examDate,
        (futureDeadlines.get(subject.examDate) ?? 0) + unfinished,
      );
    }
    for (const topic of topics) {
      if (
        topic.prerequisiteIds.some(
          (id) => !state.topics.some((t) => t.id === id),
        )
      ) {
        warnings.add(
          `${topic.name} has a missing prerequisite. Update its topic settings.`,
        );
      }
    }
  }
  let neededAfterHorizon = 0;
  let openCapacity = 0;
  let date = end;
  for (const [deadline, unfinished] of futureDeadlines) {
    neededAfterHorizon += unfinished;
    while (date < deadline) {
      openCapacity += slotsForDay(state, date, 0, days).reduce(
        (sum, w) => sum + duration(w),
        0,
      );
      date = addDays(date, 1);
    }
    if (neededAfterHorizon > openCapacity)
      warnings.add(
        `Study due by ${deadline} needs ${Math.ceil(neededAfterHorizon - openCapacity)} more minutes than your current schedule provides.`,
      );
  }
  const inspected = new Set<string>();
  const visiting = new Set<string>();
  const index = new Map(state.topics.map((t) => [t.id, t]));
  function checkCycle(topic: Topic) {
    if (inspected.has(topic.id)) return;
    if (visiting.has(topic.id)) {
      warnings.add(
        `${topic.name} has a circular prerequisite. Remove a dependency to schedule these topics in order.`,
      );
      return;
    }
    visiting.add(topic.id);
    for (const id of topic.prerequisiteIds) {
      const dependency = index.get(id);
      if (dependency && topicMastery(dependency) < 75) checkCycle(dependency);
    }
    visiting.delete(topic.id);
    inspected.add(topic.id);
  }
  for (const topic of state.topics) checkCycle(topic);
  return [...warnings];
}

export function getPlanWarnings(
  state: PlannerState,
  options: PlanOptions,
): string[] {
  checkOptions(options);
  checkPreferences(state.preferences);
  return planWarnings(
    state,
    options,
    addDays(options.today, options.days ?? 14),
  );
}

export function generatePlan(
  state: PlannerState,
  options: PlanOptions,
): PlanResult {
  checkOptions(options);
  checkPreferences(state.preferences);
  const { today, nowMinute = 0, days = 14 } = options;
  const end = addDays(today, days);
  const keep: Session[] = [];
  for (const s of state.sessions) {
    if (s.status !== "planned") keep.push(s);
    else if (s.date < today || (s.date === today && s.end <= nowMinute)) {
      keep.push({ ...s, status: "missed", minutesDone: 0 });
    } else if (
      s.locked ||
      s.date >= end ||
      (s.date === today && s.start < nowMinute)
    )
      keep.push(s);
  }
  const sessions = [...keep];
  const history = planningHistory(state, keep);
  const calendar = sessionsByDate(keep);
  // Prefix sums let each choice check shared capacity up to every nearby exam.
  const capacityAtDate = new Map<LocalDate, number>();
  const lastExam =
    state.subjects
      .map((s) => s.examDate)
      .sort()
      .at(-1) ?? today;
  let free = 0;
  for (let offset = 0; offset <= days + 366; offset++) {
    const date = addDays(today, offset);
    capacityAtDate.set(date, free);
    if (date >= lastExam) break;
    free += slotsForDay(state, date, 0, calendar).reduce(
      (sum, w) => sum + duration(w),
      0,
    );
  }
  const ids = new Set(sessions.map((s) => s.id));
  for (let offset = 0; offset < days; offset++) {
    const date = addDays(today, offset);
    if (date >= lastExam) break;
    const existing = calendar.get(date) ?? [];
    calendar.set(date, existing);
    let earliest = offset === 0 ? nowMinute : 0;
    while (earliest < 1440) {
      const open = slotsForDay(state, date, earliest, calendar);
      const slot = open[0];
      if (!slot) break;
      const best = bestTopic(
        state,
        history,
        date,
        slot,
        open.reduce((sum, w) => sum + duration(w), 0),
        capacityAtDate,
      );
      if (!best) {
        earliest = slot.end;
        continue;
      }
      const baseId = `study-${date}-${slot.start}-${best.topic.id}`;
      let id = baseId;
      let suffix = 1;
      while (ids.has(id)) id = baseId + "-" + suffix++;
      ids.add(id);
      let length = duration(slot);
      if (best.kind === "learn" || best.kind === "practice")
        length = Math.min(length, Math.ceil(best.remaining));
      if (best.kind === "recall") length = Math.min(length, 20);
      const session: Session = {
        id,
        date,
        start: slot.start,
        end: slot.start + length,
        subjectId: best.subject.id,
        topicId: best.topic.id,
        kind: best.kind,
        status: "planned",
        locked: false,
        minutesDone: 0,
        reason: best.reason,
      };
      sessions.push(session);
      history.reserve(session);
      history.observe(session);
      existing.push(session);
      earliest = session.end + state.preferences.breakMinutes;
    }
  }
  sessions.sort(byTime);
  const previous = [...state.sessions].sort(byTime);
  const changed =
    sessions.length !== previous.length ||
    sessions.some((s, i) => JSON.stringify(s) !== JSON.stringify(previous[i]));
  let next = { ...state, sessions };
  if (changed) {
    const count = sessions.filter(
      (s) => s.status === "planned" && s.date >= today && s.date < end,
    ).length;
    next = revise(
      next,
      today,
      `Updated the ${days}-day plan. ${count} study ${count === 1 ? "session" : "sessions"} scheduled.`,
    );
  }
  return { state: next, warnings: planWarnings(next, options, end) };
}

export function editSession(
  state: PlannerState,
  id: string,
  edit: SessionEdit,
  options: PlanOptions,
): PlanResult {
  checkOptions(options);
  const previous = state.sessions.find((s) => s.id === id);
  if (!previous || previous.status !== "planned")
    throw new Error("Choose a planned session to edit.");
  const topic = state.topics.find(
    (t) => t.id === (edit.topicId ?? previous.topicId),
  );
  if (!topic) throw new Error("Choose an existing topic.");
  const moved =
    (edit.date !== undefined && edit.date !== previous.date) ||
    (edit.start !== undefined && edit.start !== previous.start) ||
    (edit.end !== undefined && edit.end !== previous.end);
  const contentChanged =
    (edit.kind !== undefined && edit.kind !== previous.kind) ||
    topic.id !== previous.topicId;
  if (edit.kind !== undefined && !Object.hasOwn(kindLabels, edit.kind))
    throw new Error("Choose a valid session type.");
  const next: Session = {
    ...previous,
    ...edit,
    subjectId: topic.subjectId,
    locked:
      edit.locked ??
      (moved ||
        contentChanged ||
        (edit.notes !== undefined && edit.notes !== previous.notes) ||
        previous.locked),
    reason:
      moved || contentChanged
        ? "You chose this study session."
        : previous.reason,
  };
  if (moved || contentChanged) {
    const peers = state.sessions.filter((s) => s.id !== id);
    const problem = validatePlacement(state, next, peers, options);
    if (problem) throw new Error(problem);
    // Moving a foundation session later can break a previously valid dependent session.
    if (
      state.topics.some((t) => t.prerequisiteIds.includes(previous.topicId))
    ) {
      const revised = [...peers, next];
      for (const peer of peers.filter(
        (s) => s.status === "planned" && s.date >= options.today,
      )) {
        const dependent = state.topics.find((t) => t.id === peer.topicId);
        if (!dependent?.prerequisiteIds.includes(previous.topicId)) continue;
        const before = (s: Session) =>
          s.date < peer.date || (s.date === peer.date && s.end <= peer.start);
        if (
          prerequisitesMet(
            dependent,
            state.topics,
            state.sessions.filter(before),
          ) &&
          !prerequisitesMet(dependent, state.topics, revised.filter(before))
        )
          throw new Error(
            "This move would put a dependent session before its prerequisite.",
          );
      }
    }
  }
  const sessions = state.sessions
    .map((s) => (s.id === id ? next : s))
    .sort(byTime);
  const action = moved
    ? `Moved ${topic.name} from ${previous.date} to ${next.date}.`
    : contentChanged
      ? `Changed the study activity for ${topic.name}.`
      : edit.locked !== undefined
        ? `${next.locked ? "Locked" : "Unlocked"} ${topic.name} on ${next.date}.`
        : `Updated notes for ${topic.name}.`;
  const changed = JSON.stringify(previous) !== JSON.stringify(next);
  const updated = changed
    ? revise({ ...state, sessions }, options.today, action)
    : state;
  if (changed && (moved || contentChanged))
    return generatePlan(updated, options);
  return {
    state: updated,
    warnings: planWarnings(
      updated,
      options,
      addDays(options.today, options.days ?? 14),
    ),
  };
}

export function recordOutcome(
  state: PlannerState,
  id: string,
  outcome: Outcome,
  options: PlanOptions,
): PlanResult {
  checkOptions(options);
  const previous = state.sessions.find((s) => s.id === id);
  if (
    !previous ||
    (previous.status !== "planned" && previous.status !== "missed")
  )
    throw new Error("This session already has a recorded outcome.");
  if (!["completed", "partial", "missed", "postponed"].includes(outcome.status))
    throw new Error("Choose a valid session outcome.");
  if (previous.date > options.today && outcome.status !== "postponed")
    throw new Error("Record study on the session day or afterwards.");
  const topic = state.topics.find((t) => t.id === previous.topicId);
  if (!topic) throw new Error("This session’s topic is missing.");
  const length = duration(previous);
  const done = outcome.status === "completed" || outcome.status === "partial";
  const minutes =
    outcome.minutesDone ?? (outcome.status === "completed" ? length : 0);
  if (
    !validInteger(minutes, done ? 1 : 0, done ? length : 0) ||
    (outcome.status === "partial" && minutes >= length)
  ) {
    throw new Error(
      outcome.status === "partial"
        ? "Enter the minutes studied, below the full session length."
        : `Enter study minutes between ${done ? 1 : 0} and ${done ? length : 0}.`,
    );
  }
  if (
    outcome.confidence !== undefined &&
    !validInteger(outcome.confidence, 1, 5)
  )
    throw new Error("Confidence must be from 1 to 5.");
  if (outcome.score !== undefined && !validInteger(outcome.score, 0, 100))
    throw new Error("Enter a practice score from 0 to 100.");
  if (
    outcome.feedback !== undefined &&
    !["easy", "okay", "hard"].includes(outcome.feedback)
  )
    throw new Error("Choose a valid difficulty rating.");
  let postponeUntil: string | undefined;
  if (outcome.status === "postponed") {
    const from = previous.date > options.today ? previous.date : options.today;
    postponeUntil = outcome.postponeUntil ?? addDays(from, 1);
    if (!validDate(postponeUntil) || postponeUntil <= from)
      throw new Error("Choose a later day for the postponed topic.");
  }
  const session: Session = {
    ...previous,
    status: outcome.status,
    minutesDone: minutes,
    notes: outcome.notes ?? previous.notes,
    feedback: done ? outcome.feedback : undefined,
    confidence: done ? outcome.confidence : undefined,
    score: done ? outcome.score : undefined,
    postponeUntil,
  };
  const progress = done
    ? applyProgress(state, topic, session)
    : {
        topics: state.topics,
        sessions: state.sessions.map((s) => (s.id === id ? session : s)),
      };
  const next = revise(
    {
      ...state,
      ...progress,
    },
    options.today,
    `Recorded ${topic.name} as ${outcome.status}${done ? ` (${minutes} min)` : ""}.`,
  );
  return generatePlan(next, options);
}

function applyProgress(state: PlannerState, topic: Topic, recorded: Session) {
  const history = state.sessions
    .filter((s) => s.topicId === topic.id && studied(s))
    .sort(byTime);
  const later = history.filter((s) => byTime(s, recorded) > 0);
  const earlier = history.filter((s) => byTime(s, recorded) < 0).at(-1);
  const first = later[0];
  if (
    first &&
    first.masteryBefore === undefined &&
    earlier?.masteryAfter === undefined
  ) {
    // A legacy outcome supplies no starting value for this older session.
    // Store the student's evidence without inventing a historical percentage.
    return {
      topics: state.topics,
      sessions: state.sessions.map((s) =>
        s.id === recorded.id ? recorded : s,
      ),
    };
  }
  let mastery = first
    ? (first.masteryBefore ?? earlier?.masteryAfter ?? topicMastery(topic))
    : topicMastery(topic);
  let confidence = first
    ? (first.confidenceBefore ?? earlier?.confidence ?? topic.confidence)
    : topic.confidence;
  const updates = new Map<string, Session>();
  let previousMastery = first?.masteryBefore;
  let previousConfidence = first?.confidenceBefore;
  for (const s of [recorded, ...later]) {
    // Older workspaces lack a baseline. Keep their known historical snapshots
    // as anchors. A changed baseline also preserves a student's reassessment.
    if (s !== recorded && s.masteryBefore === undefined) {
      mastery = s.masteryAfter ?? mastery;
      confidence = s.confidence ?? confidence;
    } else {
      if (
        s !== recorded &&
        s.masteryBefore !== undefined &&
        s.masteryBefore !== previousMastery
      )
        mastery = s.masteryBefore;
      if (
        s !== recorded &&
        s.confidenceBefore !== undefined &&
        s.confidenceBefore !== previousConfidence
      )
        confidence = s.confidenceBefore;
      const delta = s.feedback === "hard" ? -5 : s.feedback === "easy" ? 8 : 4;
      const result =
        s.score === undefined
          ? mastery + (delta * s.minutesDone) / duration(s)
          : 0.6 * mastery + 0.4 * s.score;
      const masteryAfter = clamp(Math.round(result), 0, 100);
      updates.set(s.id, {
        ...s,
        masteryBefore: mastery,
        confidenceBefore: confidence,
        masteryAfter,
      });
      mastery = masteryAfter;
      confidence = s.confidence ?? confidence;
    }
    if (s !== recorded) {
      previousMastery = s.masteryAfter;
      previousConfidence = s.confidence ?? s.confidenceBefore;
    }
  }
  // Preserve explicit changes made to the topic after its latest session.
  if (first && previousMastery !== topicMastery(topic))
    mastery = topicMastery(topic);
  if (first && previousConfidence !== topic.confidence)
    confidence = topic.confidence;
  return {
    topics: state.topics.map((t) =>
      t.id === topic.id ? { ...t, mastery, confidence } : t,
    ),
    sessions: state.sessions.map((s) => updates.get(s.id) ?? s),
  };
}

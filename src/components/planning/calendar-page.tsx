import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Lock,
  Moon,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { getPlanWarnings } from "../../lib/engine";
import { kindLabels } from "../../lib/model";
import type {
  Commitment,
  PlannerState,
  Session,
  Subject,
} from "../../lib/model";
import { CommitmentEditor } from "./commitment-editor";
import {
  Action,
  EmptyState,
  PageHeading,
  colorStyle,
  displayDate,
  displayDateRange,
  firstPlanningDate,
  formatClock,
  formatDuration,
  isPlanningDate,
  lastPlanningDate,
  mondayOf,
  planOptions,
  shiftDate,
} from "./shared";
import type { PlannerPageProps } from "./shared";
import { SessionEditor, statusLabels } from "./session-editor";

type CalendarEvent = {
  id: string;
  start: number;
  end: number;
  title: string;
  color: string;
  caption: string;
} & (
  | { session: Session; commitment?: never }
  | { session?: never; commitment: Commitment }
);

type CalendarSelection =
  | { type: "session"; id: string }
  | { type: "commitment"; id?: string; date: string };

type Day = {
  date: string;
  events: CalendarEvent[];
  exams: Subject[];
  rest: boolean;
};

const hourHeight = 58;
const minimumEventHeight = 24;
const commitmentColor = "#74737d";
const dateDescription: Intl.DateTimeFormatOptions = {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
};

export function CalendarPage({
  state,
  onChange,
  options,
  initialDate,
}: PlannerPageProps & { initialDate?: string }) {
  const current = planOptions(options);
  const today = current.today;
  const [date, setDate] = useState(initialDate ?? today);
  const [view, setView] = useState<"week" | "day">("week");
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const dayViewButton = useRef<HTMLButtonElement>(null);
  const selectedSession =
    selection?.type === "session"
      ? state.sessions.find((session) => session.id === selection.id)
      : undefined;
  const selectedCommitment =
    selection?.type === "commitment"
      ? state.commitments.find((commitment) => commitment.id === selection.id)
      : undefined;
  const warnings = useMemo(
    () => getPlanWarnings(state, planOptions(options)),
    [state, options],
  );
  const weekStart = mondayOf(date);
  const weekEnd = shiftDate(weekStart, 6);
  const canGoBack = isPlanningDate(
    shiftDate(view === "week" ? weekStart : date, -1),
  );
  const canGoForward = isPlanningDate(
    shiftDate(view === "week" ? weekEnd : date, 1),
  );
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    calendarDay(state, shiftDate(weekStart, index)),
  );
  const activeDay =
    weekDays.find((day) => day.date === date) ?? calendarDay(state, date);
  const visibleDays = view === "week" ? weekDays : [activeDay];
  const plannedMinutes = visibleDays.reduce(
    (sum, day) =>
      sum +
      day.events.reduce(
        (total, event) =>
          total +
          (event.session?.status === "planned" ? event.end - event.start : 0),
        0,
      ),
    0,
  );
  const periodLabel =
    view === "week"
      ? displayDateRange(
          weekStart,
          isPlanningDate(weekEnd) ? weekEnd : lastPlanningDate,
        )
      : displayDate(date, { weekday: "long", month: "long", day: "numeric" });

  function movePeriod(direction: number) {
    const shifted = shiftDate(date, direction * (view === "week" ? 7 : 1));
    if (isPlanningDate(shifted)) setDate(shifted);
    else setDate(direction < 0 ? firstPlanningDate : lastPlanningDate);
  }

  function selectDay(nextDate: string) {
    setDate(nextDate);
    setView("day");
    dayViewButton.current?.focus({ preventScroll: true });
  }

  function selectEvent(event: CalendarEvent, eventDate: string) {
    setSelection(
      event.session
        ? { type: "session", id: event.session.id }
        : { type: "commitment", id: event.commitment.id, date: eventDate },
    );
  }

  return (
    <section className="fp-page">
      <PageHeading
        title="Calendar"
        subtitle="See your study sessions alongside everything else in your week."
      >
        <Action onClick={() => setSelection({ type: "commitment", date })}>
          <Plus size={17} /> Add commitment
        </Action>
      </PageHeading>
      <div aria-live="polite">
        {warnings.length ? (
          <section
            className="plan-warnings fp-calendar-warnings"
            aria-label="Schedule feasibility"
          >
            <h2>
              <TriangleAlert size={18} /> Schedule feasibility
            </h2>
            <ul>
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <div className="fp-panel fp-calendar">
        <header className="fp-calendar-toolbar">
          <div className="fp-calendar-controls">
            <div className="fp-inline-actions fp-calendar-arrows">
              <Action
                className="fp-icon-action"
                aria-label={`Previous ${view}`}
                disabled={!canGoBack}
                onClick={() => movePeriod(-1)}
              >
                <ChevronLeft size={20} />
              </Action>
              <Action
                className="fp-icon-action"
                aria-label={`Next ${view}`}
                disabled={!canGoForward}
                onClick={() => movePeriod(1)}
              >
                <ChevronRight size={20} />
              </Action>
            </div>
            <div
              className="fp-calendar-period"
              aria-live="polite"
              aria-atomic="true"
            >
              <h2>{periodLabel}</h2>
              <p>
                {plannedMinutes
                  ? `${formatDuration(plannedMinutes)} planned`
                  : "No planned study"}
              </p>
            </div>
          </div>
          <div className="fp-calendar-view-controls">
            <Action onClick={() => setDate(today)}>
              <CalendarDays size={16} /> Today
            </Action>
            <div className="fp-segment" role="group" aria-label="Calendar view">
              <button
                ref={dayViewButton}
                type="button"
                aria-pressed={view === "day"}
                onClick={() => setView("day")}
              >
                Day
              </button>
              <button
                type="button"
                aria-pressed={view === "week"}
                onClick={() => setView("week")}
              >
                Week
              </button>
            </div>
          </div>
        </header>
        {view === "week" ? (
          <>
            <div className="fp-calendar-desktop">
              <WeeklyCalendar
                days={weekDays}
                today={today}
                nowMinute={current.nowMinute}
                onSelectDay={selectDay}
                onSelectEvent={selectEvent}
              />
            </div>
            <div className="fp-calendar-mobile">
              <div
                className="fp-mobile-days"
                role="group"
                aria-label="Day of the week"
              >
                {weekDays.map((day) => {
                  const weekday = displayDate(day.date, { weekday: "short" });
                  const dayNumber = Number(day.date.slice(-2));
                  return (
                    <button
                      type="button"
                      key={day.date}
                      disabled={!isPlanningDate(day.date)}
                      aria-description={displayDate(day.date, dateDescription)}
                      aria-pressed={day.date === date}
                      aria-current={day.date === today ? "date" : undefined}
                      onClick={() => setDate(day.date)}
                    >
                      <span>{weekday}</span>
                      <strong>{dayNumber}</strong>
                    </button>
                  );
                })}
              </div>
              <DayAgenda day={activeDay} onSelectEvent={selectEvent} />
            </div>
          </>
        ) : (
          <DayAgenda day={activeDay} onSelectEvent={selectEvent} />
        )}
        {state.subjects.length || state.commitments.length ? (
          <div
            className="fp-calendar-legend"
            role="group"
            aria-label="Calendar legend"
          >
            {state.subjects.map((subject) => (
              <span key={subject.id} style={colorStyle(subject.color)}>
                <i />
                {subject.name}
              </span>
            ))}
            {state.commitments.length ? (
              <span style={colorStyle(commitmentColor)}>
                <i />
                Commitments
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {selectedSession ? (
        <SessionEditor
          state={state}
          onChange={onChange}
          options={current}
          session={selectedSession}
          onClose={() => setSelection(null)}
        />
      ) : null}
      {selection?.type === "commitment" &&
      (!selection.id || selectedCommitment) ? (
        <CommitmentEditor
          state={state}
          onChange={onChange}
          options={current}
          commitment={selectedCommitment}
          defaultDate={selection.date}
          onClose={() => setSelection(null)}
          onSaved={(commitment) => {
            if (commitment.date) setDate(commitment.date);
          }}
        />
      ) : null}
    </section>
  );
}

function WeeklyCalendar({
  days,
  today,
  nowMinute,
  onSelectDay,
  onSelectEvent,
}: {
  days: Day[];
  today: string;
  nowMinute?: number;
  onSelectDay: (date: string) => void;
  onSelectEvent: (event: CalendarEvent, date: string) => void;
}) {
  const allEvents = days.flatMap((day) => day.events);
  const startHour = Math.min(
    9,
    Math.floor(Math.min(...allEvents.map((event) => event.start)) / 60),
  );
  const endHour = Math.max(
    18,
    Math.ceil(Math.max(...allEvents.map((event) => event.end)) / 60),
  );
  const hours = Array.from(
    { length: endHour - startHour },
    (_, index) => startHour + index,
  );
  const minuteTop = (minute: number) =>
    ((minute - startHour * 60) / 60) * hourHeight;
  const timelineHeight = Math.max(
    hours.length * hourHeight,
    ...allEvents.map((event) => minuteTop(event.start) + minimumEventHeight),
  );

  return (
    <div className="fp-week">
      <div className="fp-week-heading">
        <span className="fp-week-time-heading">Time</span>
        {days.map((day) => (
          <div
            className="fp-week-heading-day"
            key={day.date}
            data-today={day.date === today}
          >
            <button
              type="button"
              disabled={!isPlanningDate(day.date)}
              aria-description={displayDate(day.date, dateDescription)}
              aria-current={day.date === today ? "date" : undefined}
              onClick={() => onSelectDay(day.date)}
            >
              <span>{displayDate(day.date, { weekday: "short" })}</span>
              <strong>{Number(day.date.slice(-2))}</strong>
            </button>
            {day.exams.map((subject) => (
              <span
                className="fp-exam-chip"
                key={subject.id}
                title={`${subject.name} exam`}
                style={colorStyle(subject.color)}
              >
                {subject.name} exam
              </span>
            ))}
            {day.rest ? (
              <span className="fp-calendar-rest">
                <Moon size={12} /> Rest
              </span>
            ) : null}
          </div>
        ))}
      </div>
      <div
        className="fp-week-body"
        style={
          {
            "--fp-hour-height": `${hourHeight}px`,
            minHeight: timelineHeight,
          } as CSSProperties
        }
      >
        <div className="fp-week-hours" aria-hidden="true">
          {hours.map((hour) => (
            <span key={hour}>{formatClock(hour * 60).replace(":00", "")}</span>
          ))}
        </div>
        {days.map((day) => (
          <div
            className="fp-week-column"
            data-today={day.date === today}
            key={day.date}
          >
            {nowMinute !== undefined &&
            day.date === today &&
            nowMinute >= startHour * 60 &&
            nowMinute <= endHour * 60 ? (
              <div
                className="fp-current-time"
                style={{ top: minuteTop(nowMinute) }}
                aria-hidden="true"
              />
            ) : null}
            {placeEvents(day.events).map(({ event, lane, lanes }) => {
              const style = {
                ...colorStyle(event.color),
                "--fp-event-inset": `${(lane / lanes) * 100}%`,
                "--fp-event-width": `${100 / lanes}%`,
                top: minuteTop(event.start),
                height: Math.max(
                  minimumEventHeight,
                  minuteTop(event.end) - minuteTop(event.start) - 1,
                ),
              } as CSSProperties;
              const timing = describeTiming(event, day.date);
              const description = event.session
                ? `${event.caption}, ${timing}, ${statusLabels[event.session.status]}${event.session.locked ? ", locked" : ""}`
                : `${timing}. Edit commitment.`;
              return (
                <button
                  className={
                    event.session
                      ? "fp-week-event"
                      : "fp-week-event fp-week-commitment"
                  }
                  style={style}
                  key={event.id}
                  type="button"
                  aria-description={description}
                  title={`${event.title} · ${formatClock(event.start)}–${formatClock(event.end)}`}
                  onClick={() => onSelectEvent(event, day.date)}
                >
                  <span className="fp-week-event-title">
                    {event.session?.locked ? <Lock size={11} /> : null}
                    <span>{event.title}</span>
                  </span>
                  {event.end - event.start >= 35 ? (
                    <small>
                      {formatClock(event.start)}
                      {event.session?.status === "completed" ? (
                        <Check size={12} />
                      ) : null}
                    </small>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayAgenda({
  day,
  onSelectEvent,
}: {
  day: Day;
  onSelectEvent: (event: CalendarEvent, date: string) => void;
}) {
  return (
    <div className="fp-day-agenda">
      {day.exams.length || day.rest ? (
        <div className="fp-agenda-flags">
          {day.exams.map((subject) => (
            <span
              className="fp-exam-chip"
              key={subject.id}
              style={colorStyle(subject.color)}
            >
              <CalendarDays size={14} /> {subject.name} exam
            </span>
          ))}
          {day.rest ? (
            <span className="fp-calendar-rest">
              <Moon size={14} /> Rest day
            </span>
          ) : null}
        </div>
      ) : null}
      {day.events.length ? (
        <div className="fp-agenda-list">
          {day.events.map((event) => (
            <div
              className="fp-agenda-row"
              key={event.id}
              style={colorStyle(event.color)}
            >
              <div className="fp-agenda-time" aria-hidden="true">
                <strong>{formatClock(event.start)}</strong>
                <span>{formatClock(event.end)}</span>
              </div>
              {event.session ? (
                <button
                  className="fp-agenda-event"
                  type="button"
                  aria-description={describeTiming(event, day.date)}
                  onClick={() => onSelectEvent(event, day.date)}
                >
                  <span className="fp-agenda-event-name">
                    <strong>{event.title}</strong>
                    <small>{event.caption}</small>
                  </span>
                  <span className="fp-agenda-event-details">
                    {event.session.locked ? (
                      <Lock size={14} aria-label="Locked" />
                    ) : null}
                    <span
                      className="fp-agenda-status"
                      data-status={event.session.status}
                    >
                      {statusLabels[event.session.status]}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  className="fp-agenda-event fp-agenda-commitment"
                  type="button"
                  aria-description={`${describeTiming(event, day.date)}. Edit commitment.`}
                  onClick={() => onSelectEvent(event, day.date)}
                >
                  <span className="fp-agenda-event-name">
                    <strong>{event.title}</strong>
                    <small>{event.caption}</small>
                  </span>
                  <Clock3 size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={day.rest ? <Moon size={24} /> : <CalendarDays size={24} />}
          title={day.rest ? "A day to rest" : "Your day is clear"}
          description={
            day.rest
              ? "No study is planned for this rest day."
              : "No study sessions or commitments are scheduled."
          }
        />
      )}
    </div>
  );
}

function describeTiming(event: CalendarEvent, date: string) {
  return `${displayDate(date, dateDescription)}, ${formatClock(event.start)} to ${formatClock(event.end)}`;
}

function calendarDay(state: PlannerState, date: string): Day {
  if (!isPlanningDate(date))
    return { date, events: [], exams: [], rest: false };
  const weekday = new Date(`${date}T12:00:00`).getDay();
  const sessions = state.sessions
    .filter((session) => session.date === date)
    .map((session) => {
      const subject = state.subjects.find(
        (item) => item.id === session.subjectId,
      );
      const topic = state.topics.find((item) => item.id === session.topicId);
      return {
        id: session.id,
        start: session.start,
        end: session.end,
        title: topic?.name ?? kindLabels[session.kind],
        caption: [subject?.name, kindLabels[session.kind]]
          .filter(Boolean)
          .join(" · "),
        color: subject?.color ?? "#7772c9",
        session,
      };
    });
  const commitments = state.commitments
    .filter((item) =>
      item.date ? item.date === date : item.weekdays.includes(weekday),
    )
    .map((item) => ({
      id: `commitment-${item.id}`,
      start: item.start,
      end: item.end,
      title: item.title,
      caption: "Commitment",
      color: commitmentColor,
      commitment: item,
    }));
  return {
    date,
    events: [...sessions, ...commitments].sort(
      (first, second) => first.start - second.start || second.end - first.end,
    ),
    exams: state.subjects.filter((subject) => subject.examDate === date),
    rest: state.preferences.restDays.includes(weekday),
  };
}

function placeEvents(events: CalendarEvent[]) {
  const placement: { event: CalendarEvent; lane: number; lanes: number }[] = [];
  let cluster: typeof placement = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;

  function finishCluster() {
    placement.push(
      ...cluster.map((item) => ({ ...item, lanes: laneEnds.length })),
    );
    cluster = [];
    laneEnds = [];
  }

  for (const event of events) {
    // Short events still occupy their minimum target height on the timeline.
    const visualEnd = Math.max(
      event.end,
      event.start + (minimumEventHeight * 60) / hourHeight,
    );
    if (event.start >= clusterEnd) finishCluster();
    const available = laneEnds.findIndex((end) => end <= event.start);
    const lane = available === -1 ? laneEnds.length : available;
    laneEnds[lane] = visualEnd;
    clusterEnd = Math.max(clusterEnd, visualEnd);
    cluster.push({ event, lane, lanes: 1 });
  }
  finishCluster();
  return placement;
}

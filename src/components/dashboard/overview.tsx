import Image from "next/image";
import { useMemo } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  Flag,
  Layers3,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  kindLabels,
  topicMastery,
  type PlannerState,
  type Session,
} from "@/lib/model";
import { dateObject, duration, getMetrics, timeLabel } from "@/lib/metrics";
import { Empty, Meter, SubjectIcon } from "./pieces";
import { WeeklyActivity } from "./weekly";

type Props = {
  state: PlannerState;
  today: string;
  nowMinute: number;
  warnings: string[];
  navigate: (page: "Calendar" | "Subjects" | "Analytics" | "Settings") => void;
  onSession: (s: Session) => void;
};
export function Overview({
  state,
  today,
  nowMinute,
  warnings,
  navigate,
  onSession,
}: Props) {
  const metrics = useMemo(() => getMetrics(state, today), [state, today]);
  const todayRows = metrics.ordered.filter((s) => s.date === today);
  const upcoming = metrics.ordered.filter(
    (s) =>
      s.status === "planned" &&
      (s.date > today || (s.date === today && s.end > nowMinute)),
  );
  const next = upcoming[0],
    subject = state.subjects.find((s) => s.id === next?.subjectId),
    topic = state.topics.find((t) => t.id === next?.topicId);
  const exams = metrics.bySubject
    .filter((s) => s.days >= 0)
    .sort((a, b) => a.days - b.days);
  const revision = upcoming
    .filter((s) => s.kind === "revision" || s.kind === "recall")
    .slice(0, 3);
  const needsSubjects =
    state.topics.length === 0 || exams.every(({ days }) => days === 0);
  return (
    <>
      <header className="overview-heading">
        <div>
          <h1>
            Study <em>overview</em>
          </h1>
          <p>Your study plan, progress, and upcoming exams.</p>
        </div>
        <Button
          variant="outline"
          className="outline-button"
          onClick={() => navigate("Calendar")}
        >
          <CalendarDays />
          View calendar
        </Button>
      </header>
      {warnings.length > 0 && (
        <details className="plan-warnings overview-warnings">
          <summary>
            <TriangleAlert size={18} />
            Schedule feasibility · {warnings.length}{" "}
            {warnings.length === 1 ? "issue" : "issues"}
          </summary>
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <button className="small-link" onClick={() => navigate("Settings")}>
            Review availability <ArrowRight size={14} />
          </button>
        </details>
      )}
      <div className="overview-grid">
        <section className="focus-card">
          <Image
            src="/study-books.webp"
            alt=""
            width={720}
            height={480}
            preload
            className="book-art"
          />
          <div className="focus-content">
            <div className="focus-label">
              <span />
              Next study session
            </div>
            <h2>{topic?.name ?? "Room to study"}</h2>
            {next && subject ? (
              <>
                <div className="focus-meta">
                  <span>{subject.name}</span>
                  <i />{" "}
                  <span>
                    {next.date === today
                      ? "Today"
                      : dateObject(next.date).toLocaleDateString("en-GB", {
                          weekday: "short",
                          day: "numeric",
                        })}
                    , {timeLabel(next.start)}
                  </span>
                </div>
                <Button
                  className="focus-action"
                  onClick={() => onSession(next)}
                >
                  Open session <ArrowRight />
                </Button>
              </>
            ) : (
              <>
                <p className="focus-meta">
                  {!state.topics.length
                    ? "Add a subject and topic to plan your first session."
                    : needsSubjects
                      ? "Add your next exam to plan more study sessions."
                      : "Review your topics and study windows for the next 14 days."}
                </p>
                <Button
                  className="focus-action"
                  onClick={() =>
                    navigate(needsSubjects ? "Subjects" : "Settings")
                  }
                >
                  Plan study time <ArrowRight />
                </Button>
              </>
            )}
          </div>
        </section>
        <WeeklyActivity metrics={metrics} />
        <section className="panel">
          <div className="panel-heading">
            <h2>Today’s schedule</h2>
            <span className="period">
              {todayRows.length}{" "}
              {todayRows.length === 1 ? "session" : "sessions"}
            </span>
          </div>
          <div className="panel-list">
            {todayRows.map((s) => {
              const sub = state.subjects.find((v) => v.id === s.subjectId),
                t = state.topics.find((v) => v.id === s.topicId);
              return (
                sub && (
                  <button
                    key={s.id}
                    className="schedule-row"
                    onClick={() => onSession(s)}
                  >
                    <time>{timeLabel(s.start)}</time>
                    <SubjectIcon subject={sub} />
                    <span className="row-copy">
                      <strong>{t?.name}</strong>
                      <small>
                        {sub.name} ·{" "}
                        {(s.status === "partial" || s.status === "completed") &&
                        s.minutesDone !== s.end - s.start
                          ? duration(s.minutesDone) +
                            " studied of " +
                            duration(s.end - s.start)
                          : duration(s.end - s.start)}
                      </small>
                    </span>
                    <span className={"status " + s.status}>{s.status}</span>
                    <ChevronRight size={14} />
                  </button>
                )
              );
            })}
          </div>
          {!todayRows.length && (
            <Empty>
              No sessions today. Your calendar shows the next available study
              days.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Upcoming exams</h2>
            <button className="small-link" onClick={() => navigate("Subjects")}>
              Subjects <ArrowRight size={14} />
            </button>
          </div>
          {exams.slice(0, 4).map(({ subject: s, days }) => (
            <div className="exam-row" key={s.id}>
              <span className="date-tile">
                <small>
                  {dateObject(s.examDate).toLocaleDateString("en-GB", {
                    month: "short",
                  })}
                </small>
                <b>{dateObject(s.examDate).getDate()}</b>
              </span>
              <span className="row-copy">
                <strong>{s.name}</strong>
                <small>
                  <i style={{ background: s.color }} />
                  Target {s.targetGrade || s.target + "% mastery"}
                </small>
              </span>
              <span className="days-left">
                {days === 0
                  ? "Today"
                  : days === 1
                    ? "Tomorrow"
                    : days + " days"}
              </span>
            </div>
          ))}
          {!exams.length && <Empty>Add an upcoming exam in Subjects.</Empty>}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Study progress</h2>
            <button
              className="small-link"
              onClick={() => navigate("Analytics")}
            >
              Analytics <ArrowRight size={14} />
            </button>
          </div>
          <div className="metrics-strip">
            <div>
              <Flag />
              <b>{metrics.mastery}%</b>
              <small>Mean mastery</small>
            </div>
            <div>
              <Clock3 />
              <b>{duration(metrics.completedMinutes)}</b>
              <small>Time studied</small>
            </div>
            <div>
              <Layers3 />
              <b>{duration(metrics.remaining)}</b>
              <small>Work remaining</small>
            </div>
          </div>
          {metrics.bySubject.map(({ subject: s, mastery, topics }) => (
            <details className="subject-detail" key={s.id}>
              <summary>
                <span>{s.name}</span>
                <b>{mastery}%</b>
                <ChevronRight size={14} />
              </summary>
              <Meter
                value={mastery}
                label={s.name + " mastery"}
                color={s.color}
              />
              <ul>
                {topics.map((t) => (
                  <li key={t.id}>
                    <span>{t.name}</span>
                    <b>{topicMastery(t)}%</b>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Upcoming revision</h2>
          </div>
          {revision.map((s) => (
            <button
              className="revision-row"
              key={s.id}
              onClick={() => onSession(s)}
            >
              <span className="row-copy">
                <strong>
                  {state.topics.find((t) => t.id === s.topicId)?.name}
                </strong>
                <small>
                  {kindLabels[s.kind]} · {duration(s.end - s.start)}
                </small>
              </span>
              <span>
                {dateObject(s.date).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
          {!revision.length && (
            <Empty>
              Revision appears here when a topic is due for another review.
            </Empty>
          )}
        </section>
      </div>
    </>
  );
}

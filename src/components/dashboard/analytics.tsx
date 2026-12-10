"use client";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dateObject, duration, getMetrics } from "@/lib/metrics";
import { topicMastery, type PlannerState } from "@/lib/model";
import { Empty, Meter } from "./pieces";

const tick = { fill: "var(--muted)", fontSize: 11 };
const tooltip = {
  color: "var(--ink)",
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: 6,
  fontSize: 12,
};
export default function Analytics({
  state,
  today,
}: {
  state: PlannerState;
  today: string;
}) {
  const [choice, setChoice] = useState("");
  const topic = state.topics.find((t) => t.id === choice) ?? state.topics[0];
  const metrics = useMemo(() => getMetrics(state, today), [state, today]);
  const longestStudyTime = Math.max(
    1,
    ...metrics.bySubject.map((s) => s.studied),
  );
  const history = new Map<string, number>();
  if (topic) {
    for (const s of metrics.ordered)
      if (
        s.date <= today &&
        s.topicId === topic.id &&
        s.masteryAfter !== undefined
      )
        history.set(s.date, s.masteryAfter);
    history.set(today, topicMastery(topic));
  }
  const points = [...history].map(([date, mastery]) => ({
    date,
    label: dateObject(date).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    mastery,
  }));
  return (
    <>
      <header className="overview-heading">
        <div>
          <h1>
            Study <em>analytics</em>
          </h1>
          <p>
            Explore your recorded study time, topic mastery, and exam
            preparation.
          </p>
        </div>
      </header>
      <div className="analytics-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Study time by subject</h2>
            <span className="period">All time</span>
          </div>
          {metrics.bySubject.map(({ subject, studied }) => (
            <div className="subject-progress" key={subject.id}>
              <div>
                <span>{subject.name}</span>
                <b>{duration(studied)}</b>
              </div>
              <div className="meter">
                <span
                  style={{
                    width: (100 * studied) / longestStudyTime + "%",
                    background: subject.color,
                  }}
                />
              </div>
            </div>
          ))}
          {!metrics.bySubject.length && (
            <Empty>
              Your study log will appear here after you add a subject.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Session completion</h2>
            <span className="period">Last 7 days</span>
          </div>
          <div className="chart-key">
            <span>
              <i style={{ background: "var(--chart-planned)" }} />
              Scheduled
            </span>
            <span>
              <i style={{ background: "var(--chart-completed)" }} />
              Completed
            </span>
          </div>
          <div className="analytics-chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={1}>
              <BarChart
                data={metrics.week}
                margin={{ left: -26, top: 8, right: 4, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--line)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="day"
                  tick={tick}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={tick}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={tooltip}
                  cursor={{ fill: "var(--soft)" }}
                />
                <Bar
                  name="Scheduled"
                  dataKey="planned"
                  fill="var(--chart-planned)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  name="Completed"
                  dataKey="completed"
                  fill="var(--chart-completed)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="chart-data">
            <summary>View daily counts</summary>
            <table>
              <caption className="sr-only">
                Scheduled and completed sessions by date
              </caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Scheduled</th>
                  <th scope="col">Completed</th>
                </tr>
              </thead>
              <tbody>
                {metrics.week.map((d) => (
                  <tr key={d.date}>
                    <th scope="row">{d.date}</th>
                    <td>{d.planned}</td>
                    <td>{d.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Mastery progression</h2>
          </div>
          {topic ? (
            <>
              <label className="topic-choice">
                Topic
                <select
                  value={topic.id}
                  onChange={(e) => setChoice(e.target.value)}
                >
                  {state.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {state.subjects.find((s) => s.id === t.subjectId)?.name} ·{" "}
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                  <LineChart
                    data={points}
                    margin={{ left: -18, top: 10, right: 16, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--line)"
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="label"
                      tick={tick}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={tick}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltip} />
                    <Line
                      type="linear"
                      dataKey="mastery"
                      name="Mastery (%)"
                      stroke="#8a72bb"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="panel-note">
                {points.length === 1
                  ? "One baseline observation. Log a session to track changes over time."
                  : "Last recorded mastery per day, including your current estimate."}
              </p>
              <details className="chart-data">
                <summary>View mastery history</summary>
                <table>
                  <caption className="sr-only">
                    {topic.name} mastery history
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Mastery</th>
                    </tr>
                  </thead>
                  <tbody>
                    {points.map((p) => (
                      <tr key={p.date}>
                        <th scope="row">{p.date}</th>
                        <td>{p.mastery}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          ) : (
            <Empty>Add a topic to start tracking mastery.</Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Exam readiness</h2>
          </div>
          <p className="panel-note">
            Average topic mastery compared with your target. This planning
            estimate does not predict a grade.
          </p>
          {metrics.bySubject.map(({ subject, mastery, topics }) => (
            <div className="subject-progress" key={subject.id}>
              <div>
                <span>{subject.name}</span>
                <b>
                  {topics.length
                    ? mastery + "% / " + subject.target + "%"
                    : "No topics"}
                </b>
              </div>
              <Meter
                value={mastery}
                color={subject.color}
                label={subject.name + " mastery"}
              />
            </div>
          ))}
        </section>
        <section className="panel full">
          <div className="panel-heading">
            <h2>Remaining workload</h2>
            <span className="period">{duration(metrics.remaining)} total</span>
          </div>
          {metrics.bySubject.map(({ subject, remaining, topics }) => {
            const total = topics.reduce(
              (sum, t) => sum + t.estimatedMinutes,
              0,
            );
            return (
              <div className="subject-progress" key={subject.id}>
                <div>
                  <span>{subject.name}</span>
                  <b>
                    {duration(remaining)} of {duration(total)}
                  </b>
                </div>
                <div className="meter">
                  <span
                    style={{
                      width: (100 * remaining) / Math.max(1, total) + "%",
                      background: subject.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
          <p className="panel-note">
            Initial learning and practice remaining. Revision sessions are
            scheduled separately.
          </p>
        </section>
      </div>
    </>
  );
}

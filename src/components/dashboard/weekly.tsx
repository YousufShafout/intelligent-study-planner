import { useState } from "react";
import { dateObject, duration, type getMetrics } from "@/lib/metrics";

export function WeeklyActivity({
  metrics,
}: {
  metrics: ReturnType<typeof getMetrics>;
}) {
  const [active, setActive] = useState<string | null>(null);
  const { week, weekMinutes } = metrics;
  const ceiling =
    60 * Math.max(1, Math.ceil(Math.max(...week.map((d) => d.minutes)) / 60));
  const selected = week.find((d) => d.date === active);
  return (
    <section className="panel weekly" aria-labelledby="weekly-heading">
      <div className="panel-heading">
        <h2 id="weekly-heading">Weekly activity</h2>
        <span className="period">Last 7 days</span>
      </div>
      <div className="activity-total">
        {duration(weekMinutes)} <small>studied</small>
      </div>
      <div className="week-chart" role="group" aria-label="Daily study time">
        {selected && (
          <span className="week-reading" aria-hidden="true">
            {selected.day} · {duration(selected.minutes)}
          </span>
        )}
        <div className="week-scale" aria-hidden="true">
          {[1, 0.5, 0].map((factor) => (
            <span key={factor}>{(ceiling * factor) / 60}h</span>
          ))}
        </div>
        <div className="week-bars">
          {week.map((d) => (
            <button
              key={d.date}
              type="button"
              className="week-day"
              onMouseEnter={() => setActive(d.date)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(d.date)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(d.date)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setActive(null);
              }}
            >
              <span
                className="week-bar"
                style={{ height: (d.minutes / ceiling) * 100 + "%" }}
              />
              <span className="week-day-label">{d.day}</span>
              <span className="sr-only">
                {" "}
                {dateObject(d.date).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                })}
                , {d.minutes} minutes studied
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

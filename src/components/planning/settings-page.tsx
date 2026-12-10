import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  Clock3,
  Moon,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { generatePlan } from "../../lib/engine";
import type {
  Availability,
  Commitment,
  Preferences,
} from "../../lib/model";
import {
  Action,
  ConfirmDelete,
  Field,
  PageHeading,
  PendingForm,
  displayDate,
  formatClock,
  formatDuration,
  fromClockInput,
  fromEndClockInput,
  midnightHint,
  planOptions,
  toClockInput,
  usePendingSave,
} from "./shared";
import type { PlannerPageProps } from "./shared";
import { CommitmentEditor, weekdays as days } from "./commitment-editor";

type CommitmentDialog =
  | { mode: "edit"; commitment?: Commitment }
  | { mode: "delete"; commitment: Commitment };

export function SettingsPage({
  state,
  onChange,
  options,
  setup = false,
  onFinish,
  workspace,
}: PlannerPageProps & {
  setup?: boolean;
  onFinish?: PlannerPageProps["onChange"];
  workspace?: ReactNode;
}) {
  const [preferences, setPreferences] = useState(state.preferences);
  const [dailyMinutes, setDailyMinutes] = useState(
    String(preferences.maxDailyMinutes),
  );
  const [sessionMinutes, setSessionMinutes] = useState(
    String(preferences.sessionMinutes),
  );
  const [breakMinutes, setBreakMinutes] = useState(
    String(preferences.breakMinutes),
  );
  const [commitmentDialog, setCommitmentDialog] =
    useState<CommitmentDialog | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const { saving, run } = usePendingSave();
  const current = planOptions(options);

  function updatePreferences(next: Partial<Preferences>) {
    setSaved(false);
    setError("");
    setPreferences({ ...preferences, ...next });
  }

  function updateAvailability(weekday: number, windows: Availability[]) {
    updatePreferences({
      availability: [
        ...preferences.availability.filter(
          (window) => window.weekday !== weekday,
        ),
        ...windows,
      ],
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preferences.preferredStart >= preferences.preferredEnd) {
      setError("The preferred study window must end after it starts.");
      return;
    }
    for (const day of days) {
      const windows = preferences.availability
        .filter((entry) => entry.weekday === day.id)
        .sort((a, b) => a.start - b.start);
      for (const [index, window] of windows.entries()) {
        if (
          window.start >= window.end ||
          (index > 0 && windows[index - 1].end > window.start)
        ) {
          setError(
            `${day.full} needs study windows with a start before the end and no overlap.`,
          );
          return;
        }
      }
    }
    try {
      setSaved(false);
      setError("");
      const next = generatePlan(
        {
          ...state,
          preferences: {
            ...preferences,
            maxDailyMinutes: Number(dailyMinutes),
            sessionMinutes: Number(sessionMinutes),
            breakMinutes: Number(breakMinutes),
          },
        },
        current,
      ).state;
      const result = await run(() => (onFinish ?? onChange)(next));
      if (!onFinish && result === "saved") setSaved(true);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Study settings could not be saved.",
      );
    }
  }

  async function saveCommitments(commitments: Commitment[]) {
    return onChange(generatePlan({ ...state, commitments }, current).state);
  }

  return (
    <section className="fp-page">
      {setup ? null : (
        <PageHeading
          title="Settings"
          subtitle="Make room for studying around the rest of your life."
        />
      )}
      <PendingForm className="fp-settings-stack" onSubmit={submit} saving={saving}>
        <SettingsPanel
          icon={<SlidersHorizontal size={21} />}
          title="Study routine"
          description="Choose the time and pace that work for you."
        >
          <div className="fp-form-grid fp-form-grid-three">
            <Field
              label="Daily study limit (min)"
              hint={
                dailyMinutes ? formatDuration(Number(dailyMinutes)) : undefined
              }
            >
              <input
                required
                type="number"
                min={10}
                max={1440}
                value={dailyMinutes}
                onChange={(event) => {
                  setDailyMinutes(event.target.value);
                  setSaved(false);
                }}
              />
            </Field>
            <Field label="Session length (min)">
              <input
                required
                type="number"
                min={10}
                max={180}
                value={sessionMinutes}
                onChange={(event) => {
                  setSessionMinutes(event.target.value);
                  setSaved(false);
                }}
              />
            </Field>
            <Field label="Break between sessions (min)">
              <input
                required
                type="number"
                min={0}
                max={180}
                value={breakMinutes}
                onChange={(event) => {
                  setBreakMinutes(event.target.value);
                  setSaved(false);
                }}
              />
            </Field>
          </div>
          <div className="fp-subsettings">
            <div className="fp-setting-label">
              <Clock3 size={18} />
              <div>
                <h3>Preferred study time</h3>
                <p>Folio starts here when your schedule allows.</p>
              </div>
            </div>
            <div className="fp-form-grid">
              <Field label="From">
                <input
                  required
                  type="time"
                  value={toClockInput(preferences.preferredStart)}
                  onChange={(event) => {
                    if (event.target.value)
                      updatePreferences({
                        preferredStart: fromClockInput(event.target.value),
                      });
                  }}
                />
              </Field>
              <Field label="To" hint={midnightHint}>
                <input
                  required
                  type="time"
                  value={toClockInput(preferences.preferredEnd)}
                  onChange={(event) => {
                    if (event.target.value)
                      updatePreferences({
                        preferredEnd: fromEndClockInput(event.target.value),
                      });
                  }}
                />
              </Field>
            </div>
          </div>
        </SettingsPanel>

        <SettingsPanel
          icon={<CalendarDays size={21} />}
          title="Weekly availability"
          description={`Add study windows for each day you can work. ${midnightHint}`}
        >
          <div className="fp-availability">
            {days.map((day) => {
              const windows = preferences.availability.filter(
                (window) => window.weekday === day.id,
              );
              const isRest = preferences.restDays.includes(day.id);
              const newWindow = nextWindow(day.id, windows, preferences);
              return (
                <div className="fp-availability-day" key={day.id}>
                  <div className="fp-availability-heading">
                    <strong>{day.full}</strong>
                    {isRest ? (
                      <span className="fp-rest-chip">
                        <Moon size={13} /> Rest day
                      </span>
                    ) : null}
                  </div>
                  <div className="fp-window-list">
                    {windows.map((window, index) => (
                      <div className="fp-window" key={index}>
                        <input
                          required
                          type="time"
                          aria-label={`${day.full} window ${index + 1} start`}
                          value={toClockInput(window.start)}
                          onChange={(event) => {
                            if (event.target.value)
                              updateAvailability(
                                day.id,
                                windows.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        start: fromClockInput(
                                          event.target.value,
                                        ),
                                      }
                                    : item,
                                ),
                              );
                          }}
                        />
                        <span aria-hidden="true">–</span>
                        <input
                          required
                          type="time"
                          aria-label={`${day.full} window ${index + 1} end`}
                          value={toClockInput(window.end)}
                          onChange={(event) => {
                            if (event.target.value)
                              updateAvailability(
                                day.id,
                                windows.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        end: fromEndClockInput(
                                          event.target.value,
                                        ),
                                      }
                                    : item,
                                ),
                              );
                          }}
                        />
                        <Action
                          className="fp-icon-action"
                          tone="ghost"
                          aria-label={`Remove ${day.full} window ${index + 1}`}
                          onClick={() =>
                            updateAvailability(
                              day.id,
                              windows.filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            )
                          }
                        >
                          <Trash2 size={15} />
                        </Action>
                      </div>
                    ))}
                    {windows.length ? null : (
                      <span className="fp-note">Unavailable</span>
                    )}
                  </div>
                  <Action
                    tone="ghost"
                    aria-label={`Add window for ${day.full}`}
                    disabled={!newWindow}
                    onClick={() => {
                      if (newWindow)
                        updateAvailability(day.id, [...windows, newWindow]);
                    }}
                  >
                    <Plus size={16} /> Add window
                  </Action>
                </div>
              );
            })}
          </div>
        </SettingsPanel>

        <SettingsPanel
          icon={<Moon size={21} />}
          title="Rest days"
          description="Keep whole days free from automatically scheduled study."
        >
          <div className="fp-day-picker" role="group" aria-label="Rest days">
            {days.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-label={`${day.short} rest day`}
                aria-description={day.full}
                aria-pressed={preferences.restDays.includes(day.id)}
                onClick={() => {
                  updatePreferences({
                    restDays: preferences.restDays.includes(day.id)
                      ? preferences.restDays.filter((id) => day.id !== id)
                      : [...preferences.restDays, day.id],
                  });
                }}
              >
                {day.short}
              </button>
            ))}
          </div>
        </SettingsPanel>

        <SettingsPanel
          icon={<CalendarClock size={21} />}
          title="Commitments"
          description="Block classes, activities, and other time you’ve already reserved."
          action={
            <Action onClick={() => setCommitmentDialog({ mode: "edit" })}>
              <Plus size={17} /> Add commitment
            </Action>
          }
        >
          {state.commitments.length ? (
            <div className="fp-commitment-list">
              {state.commitments.map((commitment) => (
                <div className="fp-commitment" key={commitment.id}>
                  <span className="fp-setting-icon">
                    <CalendarClock size={16} />
                  </span>
                  <div>
                    <strong>{commitment.title}</strong>
                    <small>
                      {commitment.date
                        ? displayDate(commitment.date, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })
                        : days
                            .filter((day) =>
                              commitment.weekdays.includes(day.id),
                            )
                            .map((day) => day.short)
                            .join(", ")}
                      {" · "}
                      {formatClock(commitment.start)}–
                      {formatClock(commitment.end)}
                    </small>
                  </div>
                  <div className="fp-inline-actions">
                    <Action
                      tone="ghost"
                      className="fp-icon-action"
                      aria-label={`Edit ${commitment.title}`}
                      onClick={() =>
                        setCommitmentDialog({ mode: "edit", commitment })
                      }
                    >
                      <Pencil size={16} />
                    </Action>
                    <Action
                      tone="ghost"
                      className="fp-icon-action"
                      aria-label={`Delete ${commitment.title}`}
                      onClick={() =>
                        setCommitmentDialog({ mode: "delete", commitment })
                      }
                    >
                      <Trash2 size={16} />
                    </Action>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="fp-note">No commitments added.</p>
          )}
        </SettingsPanel>

        <div className="fp-settings-actions">
          {error ? (
            <p className="fp-error" role="alert">
              {error}
            </p>
          ) : null}
          {saved ? (
            <p className="fp-saved" role="status">
              <Check size={16} /> Study settings saved
            </p>
          ) : null}
          <Action tone="primary" type="submit">
            {saving ? "Saving…" : setup ? (
              <>
                Create my plan <ArrowRight size={17} />
              </>
            ) : (
              "Save study settings"
            )}
          </Action>
        </div>
      </PendingForm>

      {!setup && workspace ? (
        <div className="fp-settings-workspace">{workspace}</div>
      ) : null}
      {commitmentDialog?.mode === "edit" ? (
        <CommitmentEditor
          state={state}
          onChange={onChange}
          options={current}
          commitment={commitmentDialog.commitment}
          onClose={() => setCommitmentDialog(null)}
        />
      ) : null}
      {commitmentDialog?.mode === "delete" ? (
        <ConfirmDelete
          title={`Delete ${commitmentDialog.commitment.title}?`}
          description="This time will be available for study within your regular study windows."
          onClose={() => setCommitmentDialog(null)}
          onConfirm={() =>
            saveCommitments(
              state.commitments.filter(
                (entry) => entry.id !== commitmentDialog.commitment.id,
              ),
            )
          }
        />
      ) : null}
    </section>
  );
}

function nextWindow(
  weekday: number,
  windows: Availability[],
  preferences: Preferences,
): Availability | undefined {
  if (!windows.length) {
    return {
      weekday,
      start: preferences.preferredStart,
      end: preferences.preferredEnd,
    };
  }
  const lastEnd = Math.max(...windows.map((window) => window.end));
  if (lastEnd < 1440)
    return { weekday, start: lastEnd, end: Math.min(lastEnd + 60, 1440) };

  let start = 0;
  for (const window of windows.toSorted((a, b) => a.start - b.start)) {
    if (window.start > start)
      return { weekday, start, end: Math.min(start + 60, window.start) };
    start = Math.max(start, window.end);
  }
}

function SettingsPanel({
  icon,
  title,
  description,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="fp-panel fp-settings-panel">
      <div className="fp-section-heading">
        <div className="fp-setting-label">
          <span className="fp-setting-icon">{icon}</span>
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </article>
  );
}

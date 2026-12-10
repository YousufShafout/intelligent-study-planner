import { useId, useRef, useState } from "react";
import { generatePlan } from "../../lib/engine";
import type { Commitment } from "../../lib/model";
import {
  Action,
  Field,
  Modal,
  PendingForm,
  editConflict,
  firstPlanningDate,
  fromClockInput,
  fromEndClockInput,
  lastPlanningDate,
  midnightHint,
  planOptions,
  toClockInput,
  usePendingSave,
} from "./shared";
import type { PlannerPageProps } from "./shared";

export const weekdays = [
  { id: 1, full: "Monday", short: "Mon" },
  { id: 2, full: "Tuesday", short: "Tue" },
  { id: 3, full: "Wednesday", short: "Wed" },
  { id: 4, full: "Thursday", short: "Thu" },
  { id: 5, full: "Friday", short: "Fri" },
  { id: 6, full: "Saturday", short: "Sat" },
  { id: 0, full: "Sunday", short: "Sun" },
];

export function CommitmentEditor({
  state,
  onChange,
  options,
  commitment,
  defaultDate,
  onClose,
  onSaved,
}: PlannerPageProps & {
  commitment?: Commitment;
  defaultDate?: string;
  onClose: () => void;
  onSaved?: (commitment: Commitment) => void;
}) {
  const current = planOptions(options);
  const dateToUse = defaultDate ?? current.today;
  const [title, setTitle] = useState(commitment?.title ?? "");
  const [start, setStart] = useState(toClockInput(commitment?.start ?? 900));
  const [end, setEnd] = useState(toClockInput(commitment?.end ?? 960));
  const [weekly, setWeekly] = useState(
    commitment ? !commitment.date : !defaultDate,
  );
  const [selectedDays, setSelectedDays] = useState(
    commitment?.weekdays.length
      ? commitment.weekdays
      : [defaultDate ? new Date(`${dateToUse}T12:00:00`).getDay() : 1],
  );
  const [date, setDate] = useState(commitment?.date ?? dateToUse);
  const [error, setError] = useState<{
    message: string;
    field?: "title" | "end" | "days";
  } | null>(null);
  const { saving, run } = usePendingSave();
  const titleInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  const firstDay = useRef<HTMLButtonElement>(null);
  const errorId = useId();

  function showError(field: "title" | "end" | "days", message: string) {
    setError({ field, message });
    ({ title: titleInput, end: endInput, days: firstDay })[
      field
    ].current?.focus();
  }

  const errorMessage = error ? (
    <p className="fp-error" id={errorId} role="alert">
      {error.message}
    </p>
  ) : null;

  return (
    <Modal
      title={commitment ? "Edit commitment" : "Add a commitment"}
      onClose={onClose}
      saving={saving}
    >
      <PendingForm
        className="fp-form"
        saving={saving}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!title.trim()) {
            showError("title", "Enter a commitment name.");
            return;
          }
          const startMinute = fromClockInput(start);
          const endMinute = fromEndClockInput(end);
          if (startMinute >= endMinute) {
            showError("end", "End time must be after start time.");
            return;
          }
          if (weekly && !selectedDays.length) {
            showError(
              "days",
              "Choose at least one day for a weekly commitment.",
            );
            return;
          }
          const updated: Commitment = {
            id: commitment?.id ?? crypto.randomUUID(),
            title: title.trim(),
            start: startMinute,
            end: endMinute,
            weekdays: weekly ? selectedDays : [],
            date: weekly ? undefined : date,
          };
          try {
            const commitments = commitment
              ? state.commitments.map((entry) =>
                  entry.id === updated.id ? updated : entry,
                )
              : [...state.commitments, updated];
            setError(null);
            const result = await run(() =>
              onChange(generatePlan({ ...state, commitments }, current).state),
            );
            if (result === "conflict") setError({ message: editConflict });
            else if (result) {
              onSaved?.(updated);
              onClose();
            }
          } catch (failure) {
            setError({
              message:
                failure instanceof Error
                  ? failure.message
                  : "This commitment could not be saved.",
            });
          }
        }}
      >
        <div>
          <Field label="Commitment name">
            <input
              ref={titleInput}
              required
              maxLength={90}
              placeholder="e.g. Basketball practice"
              value={title}
              aria-invalid={error?.field === "title" || undefined}
              aria-describedby={error?.field === "title" ? errorId : undefined}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          </Field>
          {error?.field === "title" ? errorMessage : null}
        </div>
        <div className="fp-form-grid">
          <Field label="Start time">
            <input
              type="time"
              required
              value={start}
              onChange={(event) => {
                setStart(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <div>
            <Field label="End time" hint={midnightHint}>
              <input
                ref={endInput}
                type="time"
                required
                value={end}
                aria-invalid={error?.field === "end" || undefined}
                aria-describedby={error?.field === "end" ? errorId : undefined}
                onChange={(event) => {
                  setEnd(event.target.value);
                  setError(null);
                }}
              />
            </Field>
            {error?.field === "end" ? errorMessage : null}
          </div>
        </div>
        <Field label="Repeats">
          <select
            value={weekly ? "weekly" : "once"}
            onChange={(event) => {
              setWeekly(event.target.value === "weekly");
              setError(null);
            }}
          >
            <option value="weekly">Every week</option>
            <option value="once">One time</option>
          </select>
        </Field>
        {weekly ? (
          <fieldset
            className="fp-fieldset"
            aria-describedby={error?.field === "days" ? errorId : undefined}
          >
            <legend>Days of the week</legend>
            <div className="fp-day-picker">
              {weekdays.map((day, index) => (
                <button
                  key={day.id}
                  ref={index === 0 ? firstDay : undefined}
                  type="button"
                  aria-description={day.full}
                  aria-pressed={selectedDays.includes(day.id)}
                  onClick={() => {
                    setError(null);
                    setSelectedDays(
                      selectedDays.includes(day.id)
                        ? selectedDays.filter((id) => day.id !== id)
                        : [...selectedDays, day.id],
                    );
                  }}
                >
                  {day.short}
                </button>
              ))}
            </div>
            {error?.field === "days" ? errorMessage : null}
          </fieldset>
        ) : (
          <Field label="Date">
            <input
              type="date"
              required
              min={firstPlanningDate}
              max={lastPlanningDate}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        )}
        {error && !error.field ? errorMessage : null}
        <div className="fp-modal-actions">
          <Action onClick={onClose}>Cancel</Action>
          <Action tone="primary" type="submit">
            {saving ? "Saving…" : commitment ? "Save commitment" : "Add commitment"}
          </Action>
        </div>
      </PendingForm>
    </Modal>
  );
}

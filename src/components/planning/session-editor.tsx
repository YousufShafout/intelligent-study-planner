import { CalendarDays, Check, Clock3, Lock, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { addDays, editSession, recordOutcome } from "../../lib/engine";
import { kindLabels } from "../../lib/model";
import type {
  Feedback,
  Outcome,
  Session,
  SessionKind,
  SessionStatus,
} from "../../lib/model";
import {
  Action,
  Field,
  Modal,
  PendingForm,
  colorStyle,
  displayDate,
  editConflict,
  firstPlanningDate,
  formatClock,
  formatDuration,
  fromClockInput,
  fromEndClockInput,
  lastPlanningDate,
  midnightHint,
  planOptions,
  toClockInput,
  usePendingSave,
} from "./shared";
import type { PlannerPageProps } from "./shared";

export const statusLabels: Record<SessionStatus, string> = {
  planned: "Planned",
  completed: "Completed",
  partial: "Partially done",
  missed: "Missed",
  postponed: "Postponed",
};
const outcomes = ["completed", "partial", "missed", "postponed"] as const;
const difficultyLabels: Record<Feedback, string> = {
  easy: "Easy",
  okay: "Okay",
  hard: "Hard",
};

export interface SessionEditorProps extends PlannerPageProps {
  session: Session;
  onClose: () => void;
  mode?: "edit" | "feedback";
}

export function SessionEditor(props: SessionEditorProps) {
  return <SessionForm key={props.session.id} {...props} />;
}

function SessionForm({
  state,
  onChange,
  options,
  session,
  onClose,
  mode = "edit",
}: SessionEditorProps) {
  const current = planOptions(options);
  const future = session.date > current.today;
  const postponeFrom = future ? session.date : current.today;
  const canPostpone = postponeFrom < lastPlanningDate;
  const editable = session.status === "planned";
  const loggable = editable || session.status === "missed";
  const [tab, setTab] = useState(
    (mode === "feedback" && (!future || canPostpone)) || !editable
      ? "feedback"
      : "edit",
  );
  const [date, setDate] = useState(session.date);
  const [start, setStart] = useState(toClockInput(session.start));
  const [end, setEnd] = useState(toClockInput(session.end));
  const [topicId, setTopicId] = useState(session.topicId);
  const [kind, setKind] = useState(session.kind);
  const [locked, setLocked] = useState(session.locked);
  const [notes, setNotes] = useState(session.notes ?? "");
  const [status, setStatus] = useState<Outcome["status"]>(
    future ? "postponed" : "completed",
  );
  const [minutesDone, setMinutesDone] = useState(
    String(session.end - session.start),
  );
  const [difficulty, setDifficulty] = useState<Feedback | "">("");
  const [confidence, setConfidence] = useState("");
  const [score, setScore] = useState("");
  const earliestPostpone = addDays(postponeFrom, 1);
  const [postponeUntil, setPostponeUntil] = useState(earliestPostpone);
  const [error, setError] = useState("");
  const { saving, run } = usePendingSave();
  const subject = state.subjects.find(
    (entry) => entry.id === session.subjectId,
  );
  const topic = state.topics.find((entry) => entry.id === session.topicId);
  const completeWork = status === "completed" || status === "partial";
  const duration = session.end - session.start;
  const trimmedNotes = notes.trim() || undefined;
  const notesChanged = trimmedNotes !== (session.notes?.trim() || undefined);
  const timingChanged =
    date !== session.date ||
    start !== toClockInput(session.start) ||
    end !== toClockInput(session.end);
  const activityChanged = topicId !== session.topicId || kind !== session.kind;
  const manualEdit = timingChanged || activityChanged || notesChanged;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await run(() => {
        setError("");
        const next =
          tab === "edit"
            ? editSession(
                state,
                session.id,
                {
                  date,
                  start: fromClockInput(start),
                  end: fromEndClockInput(end),
                  topicId,
                  kind,
                  notes: trimmedNotes,
                  locked: manualEdit || locked,
                },
                current,
              )
            : recordOutcome(
                state,
                session.id,
                {
                  status,
                  minutesDone: completeWork ? Number(minutesDone) : undefined,
                  feedback: completeWork && difficulty ? difficulty : undefined,
                  confidence:
                    completeWork && confidence ? Number(confidence) : undefined,
                  score: completeWork && score ? Number(score) : undefined,
                  notes: trimmedNotes,
                  postponeUntil: status === "postponed" ? postponeUntil : undefined,
                },
                current,
              );
        return onChange(next.state);
      });
      if (result === "conflict") setError(editConflict);
      else if (result) onClose();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "This session could not be saved.",
      );
    }
  }

  return (
    <Modal
      title={topic?.name ?? "Study session"}
      description={subject?.name}
      onClose={onClose}
      saving={saving}
    >
      <div
        className="fp-session-overview"
        style={colorStyle(subject?.color ?? "#7772c9")}
      >
        <span className="fp-session-type">
          <i />
          {kindLabels[session.kind]}
        </span>
        <span>
          <CalendarDays size={15} />
          {displayDate(session.date, { month: "short", day: "numeric" })}
        </span>
        <span>
          <Clock3 size={15} />
          {formatClock(session.start)} · {formatDuration(duration)}
        </span>
        {session.locked ? (
          <span>
            <Lock size={14} /> Locked
          </span>
        ) : null}
      </div>
      {editable && (!future || canPostpone) ? (
        <div
          className="fp-segment fp-editor-tabs"
          role="group"
          aria-label="Session actions"
        >
          <button
            type="button"
            aria-pressed={tab === "edit"}
            disabled={saving}
            onClick={() => {
              setTab("edit");
              setError("");
            }}
          >
            Edit session
          </button>
          <button
            type="button"
            aria-pressed={tab === "feedback"}
            disabled={saving}
            onClick={() => {
              setTab("feedback");
              setError("");
            }}
          >
            {future ? "Postpone" : "Log outcome"}
          </button>
        </div>
      ) : null}
      {loggable ? (
        <PendingForm className="fp-form" onSubmit={save} saving={saving}>
          {tab === "edit" ? (
            <>
              <div className="fp-form-grid">
                <Field label="Topic">
                  <select
                    value={topicId}
                    onChange={(event) => setTopicId(event.target.value)}
                  >
                    {state.subjects.map((item) => (
                      <optgroup label={item.name} key={item.id}>
                        {state.topics
                          .filter(
                            (candidate) => candidate.subjectId === item.id,
                          )
                          .map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.name}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                <Field label="Activity">
                  <select
                    value={kind}
                    onChange={(event) =>
                      setKind(event.target.value as SessionKind)
                    }
                  >
                    {Object.entries(kindLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Date">
                <input
                  required
                  type="date"
                  min={firstPlanningDate}
                  max={lastPlanningDate}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </Field>
              <div className="fp-form-grid">
                <Field label="Start time">
                  <input
                    required
                    type="time"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </Field>
                <Field label="End time" hint={midnightHint}>
                  <input
                    required
                    type="time"
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                  />
                </Field>
              </div>
              <label className="fp-check fp-session-lock">
                <input
                  type="checkbox"
                  checked={locked || manualEdit}
                  disabled={manualEdit}
                  onChange={(event) => setLocked(event.target.checked)}
                />
                <span>
                  Keep this session fixed
                  <small>
                    {manualEdit
                      ? "Manually edited sessions stay fixed when Folio replans."
                      : "Folio preserves the time and topic when it replans."}
                  </small>
                </span>
              </label>
            </>
          ) : (
            <>
              <Field label="Outcome">
                <select
                  value={status}
                  onChange={(event) => {
                    const nextStatus = event.target.value as Outcome["status"];
                    setStatus(nextStatus);
                    if (nextStatus === "completed")
                      setMinutesDone(String(duration));
                    if (nextStatus === "partial")
                      setMinutesDone(
                        String(Math.max(1, Math.floor(duration / 2))),
                      );
                  }}
                >
                  {(future ? (["postponed"] as const) : outcomes)
                    .filter((entry) => entry !== "partial" || duration > 1)
                    .filter((entry) => entry !== "postponed" || canPostpone)
                    .map((entry) => (
                      <option key={entry} value={entry}>
                        {statusLabels[entry]}
                      </option>
                    ))}
                </select>
              </Field>
              {completeWork ? (
                <Field label="Minutes studied">
                  <input
                    required
                    type="number"
                    min={1}
                    max={status === "partial" ? duration - 1 : duration}
                    value={minutesDone}
                    onChange={(event) => setMinutesDone(event.target.value)}
                  />
                </Field>
              ) : null}
              {status === "postponed" ? (
                <Field
                  label="Reschedule on or after"
                  hint="Folio will look for the next available study window."
                >
                  <input
                    required
                    type="date"
                    min={earliestPostpone}
                    max={lastPlanningDate}
                    value={postponeUntil}
                    onChange={(event) => setPostponeUntil(event.target.value)}
                  />
                </Field>
              ) : null}
              {completeWork ? (
                <>
                  <Field label="How difficult was it?">
                    <select
                      value={difficulty}
                      onChange={(event) =>
                        setDifficulty(event.target.value as Feedback | "")
                      }
                    >
                      <option value="">Choose a difficulty (optional)</option>
                      {Object.entries(difficultyLabels).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>
                  <div className="fp-form-grid">
                    <Field label="Confidence">
                      <select
                        value={confidence}
                        onChange={(event) => setConfidence(event.target.value)}
                      >
                        <option value="">Choose 1–5 (optional)</option>
                        {[
                          "New to me",
                          "A little familiar",
                          "Getting there",
                          "Confident",
                          "Very confident",
                        ].map((label, index) => (
                          <option key={label} value={index + 1}>
                            {index + 1} · {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Practice score (%)">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="Optional"
                        value={score}
                        onChange={(event) => setScore(event.target.value)}
                      />
                    </Field>
                  </div>
                </>
              ) : null}
            </>
          )}
          <Field label="Notes (optional)">
            <textarea
              rows={2}
              maxLength={500}
              placeholder="What should you remember next time?"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>
          {error ? (
            <p className="fp-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="fp-modal-actions">
            <Action onClick={onClose}>Cancel</Action>
            <Action tone="primary" type="submit">
              {saving
                ? "Saving…"
                : tab === "edit"
                ? "Save session"
                : status === "postponed"
                  ? "Postpone session"
                  : "Save outcome"}
            </Action>
          </div>
        </PendingForm>
      ) : (
        <>
          <div className="fp-session-record">
            <p>
              <Check size={17} />{" "}
              <strong>{statusLabels[session.status]}</strong>
              {session.minutesDone
                ? ` · ${formatDuration(session.minutesDone)} studied`
                : ""}
            </p>
            {session.feedback ? (
              <p>Difficulty · {difficultyLabels[session.feedback]}</p>
            ) : null}
            {session.confidence !== undefined ? (
              <p>Confidence · {session.confidence}/5</p>
            ) : null}
            {session.score !== undefined ? (
              <p>Practice score · {session.score}%</p>
            ) : null}
            {session.postponeUntil ? (
              <p>
                Postponed to{" "}
                {displayDate(session.postponeUntil, {
                  month: "long",
                  day: "numeric",
                })}
              </p>
            ) : null}
            {session.notes ? <p>{session.notes}</p> : null}
          </div>
          <div className="fp-modal-actions">
            <Action onClick={onClose} disabled={saving}>Close</Action>
          </div>
        </>
      )}
      {session.reason ? (
        <p className="fp-session-reason">
          <RotateCcw size={14} /> {session.reason}
        </p>
      ) : null}
    </Modal>
  );
}

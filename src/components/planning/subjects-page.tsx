import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Clock3,
  Layers3,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { addDays, generatePlan, remainingMinutes } from "../../lib/engine";
import { kindLabels, topicMastery } from "../../lib/model";
import type { PlannerState, Subject, Topic } from "../../lib/model";
import type { WorkspaceSaveStatus } from "../../lib/storage";
import {
  Action,
  ConfirmDelete,
  EmptyState,
  Field,
  Modal,
  PageHeading,
  PendingForm,
  colorStyle,
  displayDate,
  editConflict,
  firstPlanningDate,
  formatDuration,
  lastPlanningDate,
  planOptions,
  usePendingSave,
} from "./shared";
import type { PlannerPageProps } from "./shared";

const subjectColors = [
  "#7772c9",
  "#498b78",
  "#c57d5f",
  "#b56886",
  "#5f87b8",
  "#ad863c",
  "#8d75a0",
  "#607f87",
];
const importanceLabels = ["Low", "Somewhat low", "Medium", "High", "Essential"];
const confidenceLabels = [
  "New to me",
  "A little familiar",
  "Getting there",
  "Confident",
  "Very confident",
];

type SubjectDialog =
  | {
      type: "subject";
      subject?: Subject;
    }
  | {
      type: "topic";
      subject: Subject;
      topic?: Topic;
    }
  | {
      type: "delete-subject";
      subject: Subject;
    }
  | {
      type: "delete-topic";
      topic: Topic;
    };

export function SubjectsPage({
  state,
  onChange,
  options,
  setup = false,
}: PlannerPageProps & { setup?: boolean }) {
  const [activeId, setActiveId] = useState(state.subjects[0]?.id ?? "");
  const [dialog, setDialog] = useState<SubjectDialog | null>(null);
  const activeSubject =
    state.subjects.find((subject) => subject.id === activeId) ??
    state.subjects[0];
  const topics = state.topics.filter(
    (topic) => topic.subjectId === activeSubject?.id,
  );
  const current = planOptions(options);
  const averageMastery = topics.length
    ? Math.round(
        topics.reduce((total, topic) => total + topicMastery(topic), 0) /
          topics.length,
      )
    : 0;

  async function save(nextState: PlannerState) {
    return onChange(generatePlan(nextState, current).state);
  }

  function removeTopics(ids: string[], subjectId?: string) {
    const removed = new Set(ids);
    return save({
      ...state,
      subjects: state.subjects.filter((subject) => subject.id !== subjectId),
      topics: state.topics
        .filter((topic) => !removed.has(topic.id))
        .map((topic) => ({
          ...topic,
          prerequisiteIds: topic.prerequisiteIds.filter(
            (id) => !removed.has(id),
          ),
        })),
      sessions: state.sessions.filter(
        (session) =>
          !removed.has(session.topicId) && session.subjectId !== subjectId,
      ),
    });
  }

  return (
    <section className="fp-page">
      <PageHeading
        title={setup ? "What are you studying?" : "Subjects"}
        subtitle={
          setup
            ? "Add your subjects and at least one topic to plan your first study sessions."
            : "Organize your topics, exam dates, and learning goals."
        }
      >
        <Action tone="primary" onClick={() => setDialog({ type: "subject" })}>
          <Plus size={18} /> Add subject
        </Action>
      </PageHeading>

      {activeSubject ? (
        <div className="fp-subject-layout">
          <aside className="fp-panel fp-subject-list" aria-label="Subjects">
            <div className="fp-list-heading">
              <h2>Your subjects</h2>
              <span>{state.subjects.length}</span>
            </div>
            <div className="fp-subject-choices">
              {state.subjects.map((subject) => (
                <button
                  type="button"
                  key={subject.id}
                  className="fp-subject-choice"
                  aria-pressed={subject.id === activeSubject.id}
                  style={colorStyle(subject.color)}
                  onClick={() => setActiveId(subject.id)}
                >
                  <span className="fp-subject-icon">
                    <BookOpen size={17} />
                  </span>
                  <span className="fp-subject-choice-text">
                    <strong>{subject.name}</strong>
                    <small>
                      {
                        state.topics.filter(
                          (topic) => topic.subjectId === subject.id,
                        ).length
                      }{" "}
                      topics
                    </small>
                  </span>
                  <ArrowUpRight size={15} className="fp-subject-arrow" />
                </button>
              ))}
            </div>
          </aside>

          <div className="fp-subject-main">
            <article
              className="fp-panel fp-subject-summary"
              style={colorStyle(activeSubject.color)}
            >
              <div className="fp-section-heading">
                <div className="fp-subject-name">
                  <span className="fp-subject-icon">
                    <BookOpen size={23} />
                  </span>
                  <div>
                    <h2>{activeSubject.name}</h2>
                    <p>
                      {importanceLabels[activeSubject.priority - 1]} priority
                    </p>
                  </div>
                </div>
                <div className="fp-inline-actions">
                  <Action
                    onClick={() =>
                      setDialog({ type: "subject", subject: activeSubject })
                    }
                  >
                    <Pencil size={15} /> Edit subject
                  </Action>
                  <Action
                    tone="ghost"
                    className="fp-icon-action"
                    aria-label={`Delete ${activeSubject.name}`}
                    onClick={() =>
                      setDialog({
                        type: "delete-subject",
                        subject: activeSubject,
                      })
                    }
                  >
                    <Trash2 size={17} />
                  </Action>
                </div>
              </div>
              <div className="fp-subject-facts">
                <div>
                  <CalendarDays size={17} />
                  <span>Exam date</span>
                  <strong>
                    {displayDate(activeSubject.examDate, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </strong>
                </div>
                <div>
                  <Target size={17} />
                  <span>Target mastery</span>
                  <strong>{activeSubject.target}%</strong>
                </div>
                <div>
                  <Layers3 size={17} />
                  <span>Average mastery</span>
                  <strong>{topics.length ? `${averageMastery}%` : "—"}</strong>
                </div>
                {activeSubject.targetGrade ? (
                  <div>
                    <BookOpen size={17} />
                    <span>Target grade</span>
                    <strong>{activeSubject.targetGrade}</strong>
                  </div>
                ) : null}
              </div>
            </article>

            <article className="fp-panel fp-topic-panel">
              <div className="fp-section-heading">
                <div>
                  <h2>Topics</h2>
                  <p>Set priorities and prerequisites for this subject.</p>
                </div>
                <Action
                  onClick={() =>
                    setDialog({ type: "topic", subject: activeSubject })
                  }
                >
                  <Plus size={17} /> Add topic
                </Action>
              </div>
              {topics.length ? (
                <div className="fp-topic-table">
                  <div className="fp-topic-table-heading" aria-hidden="true">
                    <span>Topic</span>
                    <span>Mastery</span>
                    <span>Time left</span>
                    <span />
                  </div>
                  {topics.map((topic) => {
                    const mastery = topicMastery(topic);
                    const prereqs = topic.prerequisiteIds
                      .map(
                        (id) =>
                          state.topics.find((entry) => entry.id === id)?.name,
                      )
                      .filter(Boolean);
                    const left = remainingMinutes(state, topic.id);
                    return (
                      <div className="fp-topic-row" key={topic.id}>
                        <div className="fp-topic-title">
                          <button
                            className="fp-text-action"
                            type="button"
                            onClick={() =>
                              setDialog({
                                type: "topic",
                                subject: activeSubject,
                                topic,
                              })
                            }
                          >
                            {topic.name}
                          </button>
                          <small>
                            {importanceLabels[topic.importance - 1]} importance
                            {prereqs.length
                              ? ` · After ${prereqs.join(", ")}`
                              : ""}
                          </small>
                        </div>
                        <div className="fp-topic-mastery">
                          <span
                            className="fp-mini-progress"
                            style={colorStyle(activeSubject.color)}
                            aria-hidden="true"
                          >
                            <i style={{ width: `${mastery}%` }} />
                          </span>
                          <span aria-label={`${mastery}% mastery`}>
                            {mastery}%
                          </span>
                        </div>
                        <span className="fp-topic-duration">
                          <Clock3 size={14} />
                          {formatDuration(left)}
                        </span>
                        <div className="fp-inline-actions fp-topic-actions">
                          <Action
                            tone="ghost"
                            className="fp-icon-action"
                            aria-label={`Edit ${topic.name}`}
                            onClick={() =>
                              setDialog({
                                type: "topic",
                                subject: activeSubject,
                                topic,
                              })
                            }
                          >
                            <Pencil size={15} />
                          </Action>
                          <Action
                            tone="ghost"
                            className="fp-icon-action"
                            aria-label={`Delete ${topic.name}`}
                            onClick={() =>
                              setDialog({ type: "delete-topic", topic })
                            }
                          >
                            <Trash2 size={15} />
                          </Action>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<Layers3 size={23} />}
                  title="No topics yet"
                  description="Add the first topic you want to study for this exam."
                />
              )}
            </article>
          </div>
        </div>
      ) : (
        <div className="fp-panel">
          <EmptyState
            icon={<BookOpen size={27} />}
            title="What are you studying?"
            description="Create a subject and add the topics you’ll need to cover."
          >
            <Action
              tone="primary"
              onClick={() => setDialog({ type: "subject" })}
            >
              <Plus size={17} /> Add your first subject
            </Action>
          </EmptyState>
        </div>
      )}

      {dialog?.type === "subject" ? (
        <SubjectForm
          key={dialog.subject?.id ?? "new"}
          subject={dialog.subject}
          initialDate={addDays(current.today, 30)}
          suggestedColor={
            subjectColors[state.subjects.length % subjectColors.length]
          }
          onClose={() => setDialog(null)}
          onSave={async (subject) => {
            const result = await save({
              ...state,
              subjects: dialog.subject
                ? state.subjects.map((entry) =>
                    entry.id === subject.id ? subject : entry,
                  )
                : [...state.subjects, subject],
            });
            if (result !== "conflict") setActiveId(subject.id);
            return result;
          }}
        />
      ) : null}
      {dialog?.type === "topic" ? (
        <TopicForm
          key={dialog.topic?.id ?? "new"}
          state={state}
          subject={dialog.subject}
          topic={dialog.topic}
          onClose={() => setDialog(null)}
          onSave={(topic) =>
            save({
              ...state,
              topics: dialog.topic
                ? state.topics.map((entry) =>
                    entry.id === topic.id ? topic : entry,
                  )
                : [...state.topics, topic],
            })
          }
        />
      ) : null}
      {dialog?.type === "delete-subject" ? (
        <ConfirmDelete
          title={`Delete ${dialog.subject.name}?`}
          description="This also deletes its topics, study sessions, and session history."
          onClose={() => setDialog(null)}
          onConfirm={() =>
            removeTopics(
              state.topics
                .filter((topic) => topic.subjectId === dialog.subject.id)
                .map((topic) => topic.id),
              dialog.subject.id,
            )
          }
        />
      ) : null}
      {dialog?.type === "delete-topic" ? (
        <ConfirmDelete
          title={`Delete ${dialog.topic.name}?`}
          description="This also deletes its study sessions and removes it from other topics’ prerequisites."
          onClose={() => setDialog(null)}
          onConfirm={() => removeTopics([dialog.topic.id])}
        />
      ) : null}
    </section>
  );
}

function SubjectForm({
  subject,
  initialDate,
  suggestedColor,
  onClose,
  onSave,
}: {
  subject?: Subject;
  initialDate: string;
  suggestedColor: string;
  onClose: () => void;
  onSave: (subject: Subject) => Promise<WorkspaceSaveStatus>;
}) {
  const [name, setName] = useState(subject?.name ?? "");
  const [examDate, setExamDate] = useState(subject?.examDate ?? initialDate);
  const [target, setTarget] = useState(String(subject?.target ?? 80));
  const [targetGrade, setTargetGrade] = useState(subject?.targetGrade ?? "");
  const [priority, setPriority] = useState(subject?.priority ?? 3);
  const [color, setColor] = useState(subject?.color ?? suggestedColor);
  const [error, setError] = useState("");
  const { saving, run } = usePendingSave();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      setError("");
      const result = await run(() => onSave({
        id: subject?.id ?? crypto.randomUUID(),
        name: name.trim(),
        examDate,
        target: Number(target),
        targetGrade: targetGrade.trim() || undefined,
        priority,
        color,
      }));
      if (result === "conflict") setError(editConflict);
      else if (result) onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "This subject could not be saved.");
    }
  }

  return (
    <Modal title={subject ? "Edit subject" : "Add a subject"} onClose={onClose} saving={saving}>
      <PendingForm className="fp-form" onSubmit={submit} saving={saving}>
        <Field label="Subject name">
          <input
            required
            maxLength={80}
            placeholder="e.g. Mathematics"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="fp-form-grid">
          <Field label="Exam date">
            <input
              type="date"
              required
              min={firstPlanningDate}
              max={lastPlanningDate}
              value={examDate}
              onChange={(event) => setExamDate(event.target.value)}
            />
          </Field>
          <Field label="Priority">
            <select
              value={priority}
              onChange={(event) => setPriority(Number(event.target.value))}
            >
              {importanceLabels.map((label, index) => (
                <option value={index + 1} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Target mastery (%)">
            <input
              required
              type="number"
              min={0}
              max={100}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </Field>
          <Field label="Target grade (optional)">
            <input
              maxLength={20}
              placeholder="e.g. A or 7"
              value={targetGrade}
              onChange={(event) => setTargetGrade(event.target.value)}
            />
          </Field>
        </div>
        <fieldset className="fp-fieldset">
          <legend>Calendar color</legend>
          <div className="fp-swatches">
            {(subjectColors.includes(color)
              ? subjectColors
              : [...subjectColors, color]
            ).map((entry, index) => (
              <button
                type="button"
                key={entry}
                className="fp-swatch"
                style={colorStyle(entry)}
                aria-label={
                  [
                    `Periwinkle`,
                    "Jade",
                    "Terracotta",
                    "Rose",
                    "Blue",
                    "Gold",
                    "Plum",
                    "Slate",
                    "Current subject color",
                  ][index]
                }
                aria-pressed={entry === color}
                onClick={() => setColor(entry)}
              />
            ))}
          </div>
        </fieldset>
        {error ? <p className="fp-error" role="alert">{error}</p> : null}
        <div className="fp-modal-actions">
          <Action onClick={onClose}>Cancel</Action>
          <Action tone="primary" type="submit" disabled={!name.trim()}>
            {saving ? "Saving…" : subject ? "Save subject" : "Add subject"}
          </Action>
        </div>
      </PendingForm>
    </Modal>
  );
}

function TopicForm({
  state,
  subject,
  topic,
  onClose,
  onSave,
}: {
  state: PlannerState;
  subject: Subject;
  topic?: Topic;
  onClose: () => void;
  onSave: (topic: Topic) => Promise<WorkspaceSaveStatus>;
}) {
  const [name, setName] = useState(topic?.name ?? "");
  const [confidence, setConfidence] = useState(topic?.confidence ?? 2);
  const [mastery, setMastery] = useState(
    String(topic?.mastery ?? (topic ? topicMastery(topic) : 25)),
  );
  const [estimated, setEstimated] = useState(
    String(topic?.estimatedMinutes ?? 120),
  );
  const [importance, setImportance] = useState(topic?.importance ?? 3);
  const [prerequisiteIds, setPrerequisiteIds] = useState(
    topic?.prerequisiteIds ?? [],
  );
  const [error, setError] = useState("");
  const { saving, run } = usePendingSave();
  const excludedIds = new Set(topic ? [topic.id] : []);
  const discovering = [...excludedIds];
  for (const prerequisiteId of discovering) {
    for (const candidate of state.topics) {
      if (
        !excludedIds.has(candidate.id) &&
        candidate.prerequisiteIds.includes(prerequisiteId)
      ) {
        excludedIds.add(candidate.id);
        discovering.push(candidate.id);
      }
    }
  }
  const candidates = state.topics.filter((entry) => !excludedIds.has(entry.id));
  const history = topic
    ? state.sessions
        .filter(
          (session) =>
            session.topicId === topic.id && session.status !== "planned",
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)
    : [];

  return (
    <Modal
      title={topic ? "Edit topic" : "Add a topic"}
      description={subject.name}
      onClose={onClose}
      saving={saving}
    >
      <PendingForm
        className="fp-form"
        saving={saving}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!name.trim()) return;
          try {
            setError("");
            const result = await run(() => onSave({
              id: topic?.id ?? crypto.randomUUID(),
              subjectId: subject.id,
              name: name.trim(),
              confidence,
              mastery: Number(mastery),
              estimatedMinutes: Number(estimated),
              importance,
              prerequisiteIds,
            }));
            if (result === "conflict") setError(editConflict);
            else if (result) onClose();
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : "This topic could not be saved.");
          }
        }}
      >
        <Field label="Topic name">
          <input
            required
            maxLength={110}
            placeholder="e.g. Differentiation"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="fp-form-grid">
          <Field label="Study estimate (minutes)">
            <input
              required
              type="number"
              min={5}
              max={20000}
              value={estimated}
              onChange={(event) => setEstimated(event.target.value)}
            />
          </Field>
          <Field label="Importance">
            <select
              value={importance}
              onChange={(event) => setImportance(Number(event.target.value))}
            >
              {importanceLabels.map((label, index) => (
                <option value={index + 1} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Current mastery (%)">
            <input
              required
              type="number"
              min={0}
              max={100}
              value={mastery}
              onChange={(event) => setMastery(event.target.value)}
            />
          </Field>
          <Field label="Confidence">
            <select
              value={confidence}
              onChange={(event) => setConfidence(Number(event.target.value))}
            >
              {confidenceLabels.map((label, index) => (
                <option value={index + 1} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <fieldset className="fp-fieldset">
          <legend>Prerequisites</legend>
          {candidates.length ? (
            <div
              className="fp-prerequisites"
              aria-label="Topics to study first"
            >
              {candidates.map((entry) => (
                <label className="fp-check" key={entry.id}>
                  <input
                    type="checkbox"
                    checked={prerequisiteIds.includes(entry.id)}
                    onChange={(event) =>
                      setPrerequisiteIds(
                        event.target.checked
                          ? [...prerequisiteIds, entry.id]
                          : prerequisiteIds.filter((id) => id !== entry.id),
                      )
                    }
                  />
                  <span>
                    {entry.name}
                    {entry.subjectId !== subject.id ? (
                      <small>
                        {
                          state.subjects.find(
                            (item) => item.id === entry.subjectId,
                          )?.name
                        }
                      </small>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="fp-note">
              Add other topics to choose what comes first.
            </p>
          )}
        </fieldset>
        {topic ? (
          <details className="fp-history">
            <summary>
              Session history <span>{history.length}</span>
            </summary>
            {history.length ? (
              <ul>
                {history.map((session) => (
                  <li key={session.id}>
                    <span>
                      {displayDate(session.date, {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      · {kindLabels[session.kind]}
                    </span>
                    <span>
                      {session.status.charAt(0).toUpperCase() +
                        session.status.slice(1)}
                      {session.minutesDone
                        ? ` · ${formatDuration(session.minutesDone)}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="fp-note">No outcomes recorded yet.</p>
            )}
          </details>
        ) : null}
        {error ? <p className="fp-error" role="alert">{error}</p> : null}
        <div className="fp-modal-actions">
          <Action onClick={onClose}>Cancel</Action>
          <Action tone="primary" type="submit" disabled={!name.trim()}>
            {saving ? "Saving…" : topic ? "Save topic" : "Add topic"}
          </Action>
        </div>
      </PendingForm>
    </Modal>
  );
}

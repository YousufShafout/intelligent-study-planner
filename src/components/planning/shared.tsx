import { X } from "lucide-react";
import { cloneElement, useId, useLayoutEffect, useRef, useState } from "react";
import type {
  AriaAttributes,
  ButtonHTMLAttributes,
  CSSProperties,
  FormHTMLAttributes,
  ReactElement,
  ReactNode,
} from "react";
import type { PlannerState, PlanOptions } from "../../lib/model";
import type { WorkspaceSaveStatus } from "../../lib/storage";
import "./planning.css";

export interface PlannerPageProps {
  state: PlannerState;
  onChange: (state: PlannerState) => Promise<WorkspaceSaveStatus>;
  options?: PlanOptions;
}

export function usePendingSave() {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  async function run<T>(commit: () => Promise<T>): Promise<T | undefined> {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      return await commit();
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { saving, run };
}

export const editConflict =
  "The workspace changed during this edit. Review the updated plan and try again.";

export function PendingForm({
  saving,
  ...props
}: FormHTMLAttributes<HTMLFormElement> & { saving: boolean }) {
  return (
    <fieldset className="fp-save-fields" disabled={saving}>
      <form {...props} />
    </fieldset>
  );
}

type ActionProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "plain" | "danger" | "ghost";
};

export function Action({
  tone = "plain",
  className = "",
  type = "button",
  ...props
}: ActionProps) {
  return (
    <button
      type={type}
      className={`fp-action fp-action-${tone} ${className}`}
      {...props}
    />
  );
}

export function PageHeading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header className="fp-page-heading">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactElement<AriaAttributes>;
}) {
  const labelId = useId();
  const hintId = `${labelId}-hint`;
  const input = hint ? cloneElement(children, {
    "aria-labelledby": children.props["aria-labelledby"] ?? labelId,
    "aria-describedby": [children.props["aria-describedby"], hintId].filter(Boolean).join(" "),
  }) : children;

  return (
    <label className="fp-field">
      <span id={hint ? labelId : undefined}>{label}</span>
      {input}
      {hint ? <small id={hintId}>{hint}</small> : null}
    </label>
  );
}

export function Modal({
  title,
  description,
  children,
  onClose,
  saving = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  saving?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      className="fp-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(event) => {
        if (!saving && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="fp-dialog-inner">
        <header className="fp-dialog-heading">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <Action
            tone="ghost"
            className="fp-icon-action"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={saving}
          >
            <X size={19} />
          </Action>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmDelete({
  title,
  description,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: () => Promise<WorkspaceSaveStatus>;
}) {
  const { saving, run } = usePendingSave();
  const [error, setError] = useState("");

  async function confirm() {
    try {
      setError("");
      const result = await run(onConfirm);
      if (result === "conflict") setError(editConflict);
      else if (result) onClose();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not delete this item.",
      );
    }
  }

  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      saving={saving}
    >
      {error ? (
        <p className="fp-error" role="alert">{error}</p>
      ) : null}
      <div className="fp-modal-actions">
        <Action onClick={onClose} disabled={saving}>
          Cancel
        </Action>
        <Action tone="danger" onClick={confirm} disabled={saving}>
          {saving ? "Deleting…" : "Delete"}
        </Action>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="fp-empty">
      <span className="fp-empty-icon">{icon}</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}

export function colorStyle(color: string): CSSProperties {
  return { "--fp-item-color": color } as CSSProperties;
}

export function displayDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(undefined, options).format(
    new Date(`${date}T12:00:00`),
  );
}

export const firstPlanningDate = "0001-01-01";
export const lastPlanningDate = "9999-12-31";

export function isPlanningDate(date: string) {
  return (
    date.length === 10 && date >= firstPlanningDate && date <= lastPlanningDate
  );
}

export function displayDateRange(start: string, end: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).formatRange(new Date(`${start}T12:00:00`), new Date(`${end}T12:00:00`));
}

export function formatClock(minutes: number) {
  if (minutes === 1440) return "12:00 AM";
  const hours = Math.floor(minutes / 60) % 24;
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours % 12 || 12}:${mins} ${hours >= 12 ? "PM" : "AM"}`;
}

export function toClockInput(minutes: number) {
  const minuteOfDay = minutes % 1440;
  return `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`;
}

export function fromClockInput(clock: string) {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

export function fromEndClockInput(clock: string) {
  return clock === "00:00" ? 1440 : fromClockInput(clock);
}

export const midnightHint = "Midnight ends the day.";

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${remainder ? ` ${remainder} min` : ""}`;
}

export function dateKey(date: Date) {
  const year = date.getFullYear();
  const yearKey =
    year >= 0 && year <= 9999
      ? String(year).padStart(4, "0")
      : `${year < 0 ? "-" : "+"}${String(Math.abs(year)).padStart(6, "0")}`;
  return `${yearKey}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T12:00:00`);
  shifted.setDate(shifted.getDate() + days);
  return dateKey(shifted);
}

export function mondayOf(date: string) {
  const weekday = new Date(`${date}T12:00:00`).getDay();
  return shiftDate(date, -(weekday + 6) % 7);
}

export function planOptions(options?: PlanOptions): PlanOptions {
  if (options) return options;
  const now = new Date();
  return {
    today: dateKey(now),
    nowMinute: now.getHours() * 60 + now.getMinutes(),
  };
}

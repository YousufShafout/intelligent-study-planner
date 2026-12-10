import { Atom, BookMarked, Dna, FlaskConical, Radical } from "lucide-react";
import type { Subject } from "@/lib/model";
import type { CSSProperties } from "react";
export function SubjectIcon({ subject }: { subject: Subject }) {
  const name = subject.name.toLowerCase();
  const Icon = name.includes("math")
    ? Radical
    : name.includes("phys")
      ? Atom
      : name.includes("chem")
        ? FlaskConical
        : name.includes("bio")
          ? Dna
          : BookMarked;
  return (
    <span
      className="subject-icon"
      style={{ "--subject": subject.color } as CSSProperties}
    >
      <Icon size={20} strokeWidth={1.6} />
    </span>
  );
}
export function Meter({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color?: string;
}) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="meter"
    >
      <span style={{ width: value + "%", background: color }} />
    </div>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="quiet-empty">{children}</p>;
}

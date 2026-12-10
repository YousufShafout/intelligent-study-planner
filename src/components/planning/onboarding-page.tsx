import { ArrowLeft, ArrowRight, BookOpen, Check, Clock3 } from "lucide-react";
import { useRef, useState } from "react";
import { Action, PageHeading } from "./shared";
import type { PlannerPageProps } from "./shared";
import { SettingsPage } from "./settings-page";
import { SubjectsPage } from "./subjects-page";

export function OnboardingPage({
  state,
  onChange,
  options,
  onFinish,
  onLoadDemo,
  onCancel,
}: PlannerPageProps & {
  onFinish: PlannerPageProps["onChange"];
  onLoadDemo?: () => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const top = useRef<HTMLDivElement>(null);
  const ready = state.subjects.length > 0 && state.topics.length > 0;

  function move(next: 1 | 2) {
    setStep(next);
    top.current?.focus();
    top.current?.scrollIntoView({ block: "start" });
  }

  return (
    <div
      className="fp-onboarding"
      ref={top}
      tabIndex={-1}
      role="region"
      aria-label="Set up your study plan"
    >
      <div className="fp-onboarding-bar">
        <ol className="fp-onboarding-steps" aria-label="Setup progress">
          <li aria-current={step === 1 ? "step" : undefined}>
            <span>
              {step === 2 ? <Check size={16} /> : <BookOpen size={16} />}
            </span>{" "}
            Subjects
          </li>
          <li aria-current={step === 2 ? "step" : undefined}>
            <span>
              <Clock3 size={16} />
            </span>{" "}
            Study routine
          </li>
        </ol>
        {onLoadDemo ? (
          <Action tone="ghost" onClick={onLoadDemo}>
            Explore the example plan
          </Action>
        ) : null}
      </div>
      {step === 1 ? (
        <>
          <SubjectsPage
            state={state}
            onChange={onChange}
            options={options}
            setup
          />
          <div className="fp-onboarding-footer">
            {onCancel ? <Action onClick={onCancel}>Cancel setup</Action> : null}
            <Action tone="primary" disabled={!ready} onClick={() => move(2)}>
              Continue to study routine <ArrowRight size={17} />
            </Action>
          </div>
        </>
      ) : (
        <>
          <PageHeading
            title="When can you study?"
            subtitle="Set your availability and commitments so Folio can build a plan for you."
          >
            <Action onClick={() => move(1)}>
              <ArrowLeft size={17} /> Back to subjects
            </Action>
          </PageHeading>
          <SettingsPage
            state={state}
            onChange={onChange}
            options={options}
            setup
            onFinish={onFinish}
          />
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PlayerLessonView, PracticeFeedbackView } from "@/lib/academy/contracts";
import { AcademyAnswerOption } from "./AcademyAnswerOption";
import { AcademyFeedback } from "./AcademyFeedback";
import { AcademyHeader } from "./AcademyHeader";
import { AcademyHeroImage } from "./AcademyHeroImage";
import { AcademyInstruction } from "./AcademyInstruction";
import { AcademyParagraphs } from "./AcademyParagraphs";
import { AcademyPrimaryButton } from "./AcademyPrimaryButton";
import { AcademyProgress } from "./AcademyProgress";
import { AcademyScenario } from "./AcademyScenario";
import { AcademySegmentedProgress } from "./AcademySegmentedProgress";

type AcademyLessonPlayerProps = {
  lesson: PlayerLessonView;
  onBack: () => void;
  onExit: () => void;
  onSubmitAnswer: (answerId: string) => PracticeFeedbackView | Promise<PracticeFeedbackView>;
  onComplete: (checkedItemIds?: string[]) => void | Promise<void>;
  exitLabel?: string;
  /** Leading questions already answered correctly in an earlier visit. */
  answered?: number;
  /** Extra content above the dock, used for assessment and certificate lessons. */
  children?: ReactNode;
  hideContinue?: boolean;
  /** Header navigation that is still loading. */
  navigating?: "back" | "exit" | null;
  /** True while the page after Continue is loading. */
  leaving?: boolean;
  /** Authoring preview: lets the editor show feedback live. */
  preview?: { feedback: PracticeFeedbackView | null; onFeedback: (feedback: PracticeFeedbackView | null) => void };
};

export function AcademyLessonPlayer({
  lesson,
  onBack,
  onExit,
  onSubmitAnswer,
  onComplete,
  preview,
  exitLabel,
  answered = 0,
  children,
  hideContinue,
  navigating,
  leaving,
}: AcademyLessonPlayerProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [ownFeedback, setOwnFeedback] = useState<PracticeFeedbackView | null>(null);
  const feedback = preview ? preview.feedback : ownFeedback;
  const setFeedback = preview ? preview.onFeedback : setOwnFeedback;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const authoring = Boolean(preview);
  useEffect(() => {
    const element = root.current;
    if (!element || authoring) return;
    const screen = element.closest(".academy-device-screen");
    if (screen) screen.scrollTop = 0;
    else window.scrollTo({ top: 0 });
  }, [lesson.id, authoring]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState(answered);
  const questionRef = useRef<HTMLDivElement>(null);
  const series = lesson.practice ? [lesson.practice, ...(lesson.questions ?? [])] : [];
  const index = Math.min(step, Math.max(series.length - 1, 0));
  const question = answered > 0 && answered >= series.length ? null : series[index] ?? null;
  const needsAnswer = Boolean(question);
  const checks = lesson.checklist?.items ?? [];
  const checkedCount = checks.filter((item) => checkedItems[item.id]).length;
  const requiredChecks = useMemo(
    () => (lesson.checklist?.items ?? []).filter((item) => item.required).map((item) => item.id),
    [lesson.checklist]
  );
  const checklistComplete = requiredChecks.every((id) => checkedItems[id]);
  const canContinue = (!needsAnswer || Boolean(feedback?.correct)) && checklistComplete;

  // Synchronous previews finish at once; only pending work shows the spinner.
  async function run<T>(action: () => T | Promise<T>, done?: (value: T) => void) {
    if (lock.current) return;
    setFailed(false);
    try {
      const result = action();
      if (!(result instanceof Promise)) return done?.(result);
      lock.current = true;
      setBusy(true);
      const value = await result;
      done?.(value);
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function checkAnswer() {
    if (selected) void run(() => onSubmitAnswer(selected), setFeedback);
  }

  function retryAnswer() {
    setFeedback(null);
    setSelected(null);
  }

  function continueLesson() {
    if (!canContinue) return;
    if (index < series.length - 1) {
      setStep(index + 1);
      retryAnswer();
      questionRef.current?.scrollIntoView?.({ block: "start" });
      return;
    }
    void run(() => onComplete(Object.keys(checkedItems).filter((id) => checkedItems[id])));
  }

  return (
    <div ref={root} className="academy-c academy-c-phone academy-fade-in">
      <div className="academy-c-shell">
        <AcademyHeader variant="lesson" onBack={onBack} onExit={onExit} pending={navigating} exitLabel={exitLabel ?? (preview ? "Exit" : undefined)} />
        <AcademySegmentedProgress current={lesson.number} total={lesson.totalLessons} />
        <p className="kicker">
          {lesson.moduleTitle} · {lesson.minutes} min
        </p>
        <h1>{lesson.title}</h1>
        {lesson.objective ? <p className="academy-c-objective"><strong>In this lesson:</strong> {lesson.objective}</p> : null}
        <AcademyHeroImage media={lesson.media} />
        {lesson.statement ? <AcademyParagraphs className="statement" text={lesson.statement} /> : null}
        {lesson.body ? <AcademyParagraphs className="support" text={lesson.body} /> : null}
        {lesson.instructions.map((item) => (
          <AcademyInstruction key={item.id} tone={item.tone} title={item.title} body={item.body} />
        ))}
        {lesson.comparison ? (
          <div className="academy-c-compare">
            <section className="academy-c-compare-card academy-c-compare-do">
              <h2>Do</h2>
              {lesson.comparison.doItems.map((item) => (
                <AcademyInstruction key={item.id} tone="positive" title={item.title} body={item.body} />
              ))}
            </section>
            <section className="academy-c-compare-card academy-c-compare-dont">
              <h2>Don&apos;t</h2>
              {lesson.comparison.dontItems.map((item) => (
                <AcademyInstruction key={item.id} tone="negative" title={item.title} body={item.body} />
              ))}
            </section>
          </div>
        ) : null}
        {lesson.conversation ? (
          <section className="academy-c-conversation">
            {lesson.conversation.setting ? <AcademyParagraphs className="support" text={lesson.conversation.setting} /> : null}
            {lesson.conversation.turns.map((turn) => (
              <article key={turn.id} className="academy-c-turn" data-chauffeur={/chauffeur|driver/i.test(turn.speaker) ? "true" : undefined}>
                <strong>{turn.speaker}</strong>
                <AcademyParagraphs text={turn.text} />
              </article>
            ))}
          </section>
        ) : null}
        {lesson.checklist ? (
          <section className="academy-c-checklist">
            <div aria-live="polite">
              <AcademyProgress percent={checks.length ? Math.round((checkedCount / checks.length) * 100) : 0} label={`${checkedCount} of ${checks.length} checked`} />
              {!checklistComplete ? <p className="academy-c-progress-label">Tick every required item to continue.</p> : null}
            </div>
            {lesson.checklist.items.map((item) => (
              <label key={item.id} className="academy-c-check-item">
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[item.id])}
                  onChange={(event) => setCheckedItems({ ...checkedItems, [item.id]: event.target.checked })}
                />
                <span>
                  <strong>{item.title}</strong>
                  {item.body ? <AcademyParagraphs as="em" text={item.body} /> : null}
                </span>
              </label>
            ))}
          </section>
        ) : null}
        {lesson.timeline ? (
          <ol className="academy-c-timeline">
            {lesson.timeline.steps.map((step, index) => (
              <li key={step.id}>
                <span>{index + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <AcademyParagraphs text={step.body} />
                </div>
              </li>
            ))}
          </ol>
        ) : null}
        {lesson.policy ? (
          <section className="academy-c-policy">
            {lesson.policy.rules.map((rule) => (
              <article key={rule.id}>
                <strong>{rule.title}</strong>
                <AcademyParagraphs text={rule.body} />
              </article>
            ))}
            {lesson.policy.closing ? <AcademyParagraphs className="support" text={lesson.policy.closing} /> : null}
          </section>
        ) : null}
        {children}
        {series.length > 1 && question ? (
          <div ref={questionRef}>
            <AcademyProgress percent={Math.round(((index + (feedback?.correct ? 1 : 0)) / series.length) * 100)} label={`Question ${index + 1} of ${series.length}`} />
            {feedback ? <p className="academy-c-prompt academy-c-asked">{question?.prompt}</p> : null}
          </div>
        ) : null}
        {question && !feedback ? (
          <>
            <AcademyScenario
              heading={question.heading}
              quote={question.quote}
              prompt={question.prompt}
            />
            <div className="academy-c-answers">
              {question.answers.map((answer) => (
                <AcademyAnswerOption
                  key={answer.id}
                  label={answer.label}
                  selected={selected === answer.id}
                  onSelect={() => setSelected(answer.id)}
                />
              ))}
            </div>
          </>
        ) : null}
        {feedback ? <AcademyFeedback feedback={feedback} /> : null}
        {hideContinue ? null : <div className="academy-c-dock">
          {failed ? <p className="academy-c-error" role="alert">That did not work. Please try again.</p> : null}
          {question && !feedback ? (
            <AcademyPrimaryButton disabled={!selected || Boolean(navigating)} loading={busy} onClick={checkAnswer}>
              Check answer
            </AcademyPrimaryButton>
          ) : feedback && !feedback.correct ? (
            <AcademyPrimaryButton disabled={busy} onClick={retryAnswer}>
              Try again
            </AcademyPrimaryButton>
          ) : (
            <AcademyPrimaryButton disabled={!canContinue || Boolean(navigating)} loading={busy || Boolean(leaving)} onClick={continueLesson}>
              {index < series.length - 1 ? "Next question" : "Continue"}
            </AcademyPrimaryButton>
          )}
        </div>}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import type { PlayerLessonView, PracticeFeedbackView } from "@/lib/academy/contracts";
import { AcademyAnswerOption } from "./AcademyAnswerOption";
import { AcademyFeedback } from "./AcademyFeedback";
import { AcademyHeader } from "./AcademyHeader";
import { AcademyHeroImage } from "./AcademyHeroImage";
import { AcademyInstruction } from "./AcademyInstruction";
import { AcademyPrimaryButton } from "./AcademyPrimaryButton";
import { AcademyScenario } from "./AcademyScenario";
import { AcademySegmentedProgress } from "./AcademySegmentedProgress";

type AcademyLessonPlayerProps = {
  lesson: PlayerLessonView;
  onBack: () => void;
  onExit: () => void;
  onSubmitAnswer: (answerId: string) => Promise<PracticeFeedbackView>;
  onComplete: () => Promise<void>;
};

export function AcademyLessonPlayer({
  lesson,
  onBack,
  onExit,
  onSubmitAnswer,
  onComplete,
}: AcademyLessonPlayerProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PracticeFeedbackView | null>(null);
  const [busy, setBusy] = useState(false);
  const needsAnswer = Boolean(lesson.practice);
  const canContinue = !needsAnswer || Boolean(feedback);

  async function checkAnswer() {
    if (!selected) return;
    setBusy(true);
    try {
      setFeedback(await onSubmitAnswer(selected));
    } finally {
      setBusy(false);
    }
  }

  async function continueLesson() {
    setBusy(true);
    try {
      await onComplete();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="academy-c">
      <div className="academy-c-shell">
        <AcademyHeader variant="lesson" onBack={onBack} onExit={onExit} />
        <AcademySegmentedProgress current={lesson.number} total={lesson.totalLessons} />
        <p className="kicker">
          {lesson.moduleTitle} · {lesson.minutes} min
        </p>
        <h1>{lesson.title}</h1>
        <AcademyHeroImage media={lesson.media} />
        {lesson.statement ? <p className="statement">{lesson.statement}</p> : null}
        {lesson.body ? <p className="support">{lesson.body}</p> : null}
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
        {lesson.practice && !feedback ? (
          <>
            <AcademyScenario
              heading={lesson.practice.heading}
              quote={lesson.practice.quote}
              prompt={lesson.practice.prompt}
            />
            <div className="academy-c-answers">
              {lesson.practice.answers.map((answer) => (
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
        <div className="academy-c-dock">
          {lesson.practice && !feedback ? (
            <AcademyPrimaryButton disabled={!selected || busy} onClick={checkAnswer}>
              Check answer
            </AcademyPrimaryButton>
          ) : (
            <AcademyPrimaryButton disabled={!canContinue || busy} onClick={continueLesson}>
              Continue
            </AcademyPrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}

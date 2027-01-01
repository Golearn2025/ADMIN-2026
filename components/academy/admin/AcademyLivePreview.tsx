"use client";

import { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import type { PlayerCourseView } from "@/lib/academy/contracts";
import {
  draftFeedback,
  draftFeedbackForMode,
  draftToPlayerLesson,
  draftHasQuestion,
  type LessonDraft,
  type LessonFeedbackMode,
  type LessonPreviewContext,
} from "@/lib/academy/lesson-draft";
import { AcademyCoursePlayer } from "@/components/academy/chauffeur/AcademyCoursePlayer";
import { AcademyLessonPlayer } from "@/components/academy/chauffeur/AcademyLessonPlayer";
import { AcademyDevicePreview, type AcademyPreviewDevice } from "./AcademyDevicePreview";

export type LessonPreviewState = { draft: LessonDraft; context: LessonPreviewContext };

const DEVICES = [
  { id: "phone", label: "Phone preview", Icon: Smartphone },
  { id: "tablet", label: "Tablet preview", Icon: Tablet },
  { id: "desktop", label: "Desktop preview", Icon: Monitor },
] as const;

const FEEDBACK_MODES: Array<{ id: LessonFeedbackMode; label: string }> = [
  { id: "interactive", label: "Question" },
  { id: "correct", label: "Correct feedback" },
  { id: "review", label: "Incorrect feedback" },
];

export function LessonLivePreview({ draft, context, onExit }: LessonPreviewState & { onExit: () => void }) {
  const [mode, setMode] = useState<LessonFeedbackMode>("interactive");
  const [answerId, setAnswerId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const lesson = draftToPlayerLesson(draft, context);
  const answered = answerId && lesson.practice?.answers.some((answer) => answer.id === answerId) ? answerId : null;
  // Feedback is recomputed on every render so edits appear immediately.
  const feedback = mode === "interactive" ? (answered ? draftFeedback(draft, answered) : null) : draftFeedbackForMode(draft, mode);

  function reset() {
    setMode("interactive");
    setAnswerId(null);
    setFinished(false);
  }

  return (
    <>
      {draftHasQuestion(draft) ? (
        <div className="academy-segmented academy-segmented-small" role="group" aria-label="Preview state">
          {FEEDBACK_MODES.map((item) => (
            <button key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => { reset(); setMode(item.id); }}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {finished ? <p className="academy-hint academy-preview-note" role="status">End of lesson preview.</p> : null}
      <AcademyLessonPlayer
        lesson={lesson}
        onBack={onExit}
        onExit={onExit}
        onSubmitAnswer={async (id) => {
          setAnswerId(id);
          return draftFeedback(draft, id);
        }}
        onComplete={async () => {
          reset();
          setFinished(true);
        }}
        preview={{
          feedback,
          onFeedback: (next) => {
            if (!next) reset();
          },
        }}
      />
    </>
  );
}

export function AcademyLivePreview({
  course,
  lesson,
  editing,
  onOpenLesson,
}: {
  course: PlayerCourseView | null;
  lesson: LessonPreviewState | null;
  editing: boolean;
  onOpenLesson: (lessonId: string) => void;
}) {
  const [device, setDevice] = useState<AcademyPreviewDevice>("phone");
  const [view, setView] = useState<"lesson" | "course">("lesson");
  const showLesson = editing && view === "lesson";

  return (
    <div className="academy-live-preview">
      <div className="academy-row">
        <h2 className="text-base">Live preview</h2>
        <div className="flex gap-1">
          {DEVICES.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="academy-icon-btn" data-active={device === id ? "true" : "false"} onClick={() => setDevice(id)} aria-label={label} title={label}>
              <Icon size={14} />
            </button>
          ))}
        </div>
      </div>
      {editing && course ? (
        <div className="academy-segmented" role="group" aria-label="Preview type">
          <button type="button" aria-pressed={view === "lesson"} onClick={() => setView("lesson")}>Lesson preview</button>
          <button type="button" aria-pressed={view === "course"} onClick={() => setView("course")}>Course preview</button>
        </div>
      ) : null}
      <div className="academy-device-single">
        <AcademyDevicePreview device={device} active>
          {showLesson ? (
            lesson ? (
              <LessonLivePreview key={`${lesson.context.id}-${lesson.draft.template}`} {...lesson} onExit={() => course && setView("course")} />
            ) : (
              <p className="academy-hint p-6">Loading preview…</p>
            )
          ) : course ? (
            <AcademyCoursePlayer course={course} onOpenLesson={(id) => { onOpenLesson(id); setView("lesson"); }} />
          ) : (
            <p className="academy-hint p-6">Loading preview…</p>
          )}
        </AcademyDevicePreview>
      </div>
      <p className="academy-hint text-center">This is how chauffeurs will see it.</p>
    </div>
  );
}

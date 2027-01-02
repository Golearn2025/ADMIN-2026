"use client";

import { useMemo, useState } from "react";
import type { PlayerCourseView } from "@/lib/academy/contracts";
import { AcademyBrand } from "@/components/academy/admin/AcademyBrand";
import { AcademyPhoto, ACADEMY_PRESENTATION } from "@/components/academy/admin/AcademyMedia";
import { AcademyHeader } from "./AcademyHeader";
import { AcademyHeroImage } from "./AcademyHeroImage";
import { AcademyLearnerNav, type AcademyLearnerTab } from "./AcademyLearnerNav";
import { AcademyLessonRow } from "./AcademyLessonRow";
import { AcademyPrimaryButton } from "./AcademyPrimaryButton";
import { AcademyProgress } from "./AcademyProgress";

type AcademyCoursePlayerProps = {
  course: PlayerCourseView;
  onOpenLesson: (lessonId: string, source: string) => void;
  /** The control whose navigation is pending. */
  pending?: string | null;
};

function coverOrFallback(course: PlayerCourseView) {
  if (course.cover?.src) return { kind: "media" as const, media: course.cover };
  return { kind: "presentation" as const };
}

export function AcademyCoursePlayer({ course, onOpenLesson, pending }: AcademyCoursePlayerProps) {
  const [tab, setTab] = useState<AcademyLearnerTab>("home");
  const lessons = useMemo(() => course.modules.flatMap((module) => module.lessons), [course.modules]);
  const nextLesson = lessons.find((lesson) => lesson.status !== "completed") ?? lessons[0] ?? null;
  const cover = coverOrFallback(course);

  return (
    <div className="academy-c academy-c-phone">
      <div className="academy-c-shell">
        {tab === "awards" ? (
          <>
            <header className="academy-c-header academy-c-header-home">
              <AcademyBrand stacked />
            </header>
            <h1>My awards</h1>
            <div className="academy-c-award-card">
              <AcademyBrand stacked />
              <p className="academy-c-award-kicker">Certificate of Completion</p>
              <p className="support">Certificates stay locked until assessment and certificate rules are approved.</p>
            </div>
          </>
        ) : (
          <>
            <AcademyHeader variant="home" />
            <h1>My Academy</h1>
            {cover.kind === "media" ? (
              <AcademyHeroImage media={cover.media} />
            ) : (
              <figure className="academy-c-hero academy-photo-frame">
                <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />
              </figure>
            )}
            <h2 className="academy-c-course-name">{course.title}</h2>
            <AcademyProgress percent={course.progress.percent} label={course.progress.label} />
            <p className="academy-c-progress-label">{course.progress.percent}% complete</p>
            {nextLesson ? (
              <AcademyPrimaryButton loading={pending === "next"} disabled={Boolean(pending)} onClick={() => onOpenLesson(nextLesson.id, "next")}>Continue learning</AcademyPrimaryButton>
            ) : (
              <p className="support">This course has no lessons yet.</p>
            )}
            <section>
              <h2>Up next</h2>
              {nextLesson ? (
                <AcademyLessonRow
                  title={nextLesson.title}
                  minutes={nextLesson.minutes}
                  status={nextLesson.status}
                  loading={pending === "up-next"} disabled={Boolean(pending)} onClick={() => onOpenLesson(nextLesson.id, "up-next")}
                />
              ) : (
                <p className="support">Lessons will appear here.</p>
              )}
            </section>
            {tab === "courses"
              ? course.modules.map((module) => (
                  <section key={module.id}>
                    <h2>{module.title}</h2>
                    {module.lessons.length === 0 ? <p className="support">No lessons in this module yet.</p> : null}
                    {module.lessons.map((lesson) => (
                      <AcademyLessonRow
                        key={lesson.id}
                        title={lesson.title}
                        minutes={lesson.minutes}
                        status={lesson.status}
                        loading={pending === lesson.id} disabled={Boolean(pending)} onClick={() => onOpenLesson(lesson.id, lesson.id)}
                      />
                    ))}
                  </section>
                ))
              : null}
          </>
        )}
      </div>
      <AcademyLearnerNav tab={tab} onTab={setTab} />
    </div>
  );
}

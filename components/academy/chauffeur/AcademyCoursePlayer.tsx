"use client";

import type { PlayerCourseView } from "@/lib/academy/contracts";
import { AcademyHeader } from "./AcademyHeader";
import { AcademyHeroImage } from "./AcademyHeroImage";
import { AcademyLessonRow } from "./AcademyLessonRow";
import { AcademyProgress } from "./AcademyProgress";

type AcademyCoursePlayerProps = {
  course: PlayerCourseView;
  onOpenLesson: (lessonId: string) => void;
};

export function AcademyCoursePlayer({ course, onOpenLesson }: AcademyCoursePlayerProps) {
  return (
    <div className="academy-c">
      <div className="academy-c-shell">
        <AcademyHeader variant="home" />
        <p className="kicker">Vantage Academy</p>
        <h1>{course.title}</h1>
        <p className="support">{course.description}</p>
        <AcademyHeroImage media={course.cover} />
        <div className="academy-c-course-meta">
          <h2>Your progress</h2>
          <p>{course.progress.label}</p>
        </div>
        <AcademyProgress percent={course.progress.percent} />
        {course.modules.map((module) => (
          <section key={module.id}>
            <h2>{module.title}</h2>
            {module.lessons.map((lesson) => (
              <AcademyLessonRow
                key={lesson.id}
                title={lesson.title}
                minutes={lesson.minutes}
                status={lesson.status}
                onClick={() => onOpenLesson(lesson.id)}
              />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

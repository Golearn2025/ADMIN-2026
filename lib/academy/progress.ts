import type { CourseProgressView } from "./contracts";
import type { LessonProgressRecord, LessonRecord } from "./domain";

export function calculateCourseProgress(
  lessons: LessonRecord[],
  progressRows: LessonProgressRecord[]
): CourseProgressView {
  const total = lessons.length;
  const completedIds = new Set(
    progressRows.filter((row) => row.status === "completed").map((row) => row.lessonId)
  );
  const completed = lessons.filter((lesson) => completedIds.has(lesson.id)).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return {
    completed,
    total,
    percent,
    label: `${completed} of ${total} lessons`,
  };
}

export function segmentedProgress(currentIndex: number, total: number): boolean[] {
  const count = Math.max(total, 1);
  return Array.from({ length: count }, (_, index) => index <= currentIndex);
}

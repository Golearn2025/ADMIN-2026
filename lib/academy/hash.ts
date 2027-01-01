import { createHash } from "crypto";
import type { CourseVersionRecord, LessonRecord, ModuleRecord } from "./domain";

export function contentHashForVersion(
  version: CourseVersionRecord,
  modules: ModuleRecord[],
  lessons: LessonRecord[]
): string {
  const payload = {
    version: {
      title: version.title,
      description: version.description,
      coverMediaId: version.coverMediaId,
      // Only present when set, so existing hashes stay the same.
      ...(version.coverObjectPosition ? { coverObjectPosition: version.coverObjectPosition } : {}),
      category: version.category,
      audience: version.audience,
      estimatedDurationMinutes: version.estimatedDurationMinutes,
      required: version.required,
      language: version.language,
    },
    modules: modules
      .filter((item) => item.courseVersionId === version.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({ id: item.id, title: item.title, summary: item.summary, sortOrder: item.sortOrder })),
    lessons: lessons
      .filter((item) => item.courseVersionId === version.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        id: item.id,
        moduleId: item.moduleId,
        title: item.title,
        template: item.template,
        minutes: item.minutes,
        mediaId: item.mediaId,
        ...(item.mediaObjectPosition ? { mediaObjectPosition: item.mediaObjectPosition } : {}),
        sortOrder: item.sortOrder,
        content: item.content,
      })),
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

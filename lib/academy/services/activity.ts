import type { AcademyStoreSnapshot } from "../domain";

function activityLabel(action: string, metadata: Record<string, string | number | boolean | null>) {
  if (action === "course.create") {
    const code = typeof metadata.code === "string" ? metadata.code : "";
    return code === "VL-CF-001" ? "Foundation draft created" : "Course draft created";
  }
  if (action === "module.create") return "Module added";
  if (action === "lesson.create") return "Lesson added";
  if (action === "course.update") return "Course draft updated";
  return action.replaceAll(".", " ");
}

export function recentAcademyActivity(snapshot: AcademyStoreSnapshot) {
  return [...(snapshot.audit ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6)
    .map((item) => ({
      id: item.id,
      label: activityLabel(item.action, item.metadata ?? {}),
      createdAt: item.createdAt,
    }));
}

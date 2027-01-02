import type { AcademyStoreSnapshot } from "../domain";

const LABELS: Record<string, string> = {
  "course.publish": "Version published", "course.supersede": "Version superseded", "course.new_draft": "New draft created", "course.archive": "Course archived",
  "enrolment.create": "Enrolled", "enrolment.recertify": "New cycle started", "enrolment.withdraw": "Enrolment withdrawn", "enrolment.start": "Learning started",
  "module.complete": "Module completed", "enrolment.material_complete": "All lessons completed", "enrolment.complete": "Course completed",
};

export function activityLabel(action: string, metadata: Record<string, string | number | boolean | null>) {
  if (LABELS[action]) return typeof metadata.versionNumber === "number" ? `${LABELS[action]} (v${metadata.versionNumber})` : LABELS[action];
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

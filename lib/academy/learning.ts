/** Learner management and progress. Pure, shared by the Admin views and the learner journey. */
import type { CourseProgressView } from "./contracts";
import type { AcademyStoreSnapshot, EnrolmentRecord, LessonProgressRecord, LessonRecord } from "./domain";
import { calculateCourseProgress } from "./progress";
import type { EnrolmentStatus, LessonProgressStatus } from "./statuses";
import { isProgrammeTemplate } from "./templates";
import { activityLabel } from "./services/activity";

export type Stage = "not_started" | "in_progress" | "material_complete" | "completed" | "closed";
export const STAGE_LABEL: Record<Stage, string> = {
  not_started: "Not started", in_progress: "In progress", material_complete: "Material completed", completed: "Completed", closed: "Closed",
};

export type LearningFilter = "" | "enrolled" | "started" | "progressing" | "material" | "exam" | "not_started" | "renewal";
export const LEARNING_FILTERS: Array<[LearningFilter, string]> = [
  ["", "Everyone"], ["enrolled", "Enrolled"], ["not_started", "Not started"], ["started", "Started"],
  ["progressing", "In progress"], ["material", "Material completed"], ["exam", "Ready for exam"], ["renewal", "Renewal due"],
];

export type LearningCounts = { enrolled: number; started: number; progressing: number; material: number; exam: number };
export type Renewal = { state: "unavailable" | "waiting" | "valid" | "due_soon" | "due" | "available"; label: string; dueAt: string | null; allowed: boolean };

export type EnrolmentView = {
  id: string; courseId: string; courseTitle: string; versionId: string; versionNumber: number; cycleNumber: number;
  status: EnrolmentStatus; stage: Stage; started: boolean; materialComplete: boolean; examReady: boolean; hasExam: boolean;
  progress: CourseProgressView; enrolledAt: string; completedAt: string | null; lastActivityAt: string | null;
  resumeLessonId: string | null; current: boolean; renewal: Renewal;
};
export type EnrolmentDetail = EnrolmentView & {
  modules: Array<{ id: string; title: string; completed: boolean; progress: CourseProgressView; lessons: Array<{ id: string; title: string; status: LessonProgressStatus; completedAt: string | null }> }>;
  history: Array<{ id: string; label: string; createdAt: string }>;
};
export type Person = { id: string; kind: "driver" | "learner"; displayName: string; status: string; canSignIn: boolean | null; blocked: string | null };
export type LearnerRow = Person & { enrolments: EnrolmentView[]; lastActivityAt: string | null };
export type EnrolCourse = { id: string; title: string; versionId: string; versionNumber: number };
export type LearningOverview = { unavailable: string | null; counts: LearningCounts; courses: EnrolCourse[]; rows: LearnerRow[] };
export type LearnerProfile = Person & { converted?: boolean; unavailable: string | null; courses: EnrolCourse[]; enrolments: EnrolmentDetail[]; lastActivityAt: string | null };

export const isLearningLesson = (l: Pick<LessonRecord, "template">) => !isProgrammeTemplate(l.template);
const isOpen = (s: EnrolmentStatus) => s === "active" || s === "invited";
const latest = (values: Array<string | null | undefined>) => values.filter((v): v is string => Boolean(v)).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

/** Never shows 100% while a lesson remains. */
export function learningProgress(lessons: LessonRecord[], rows: LessonProgressRecord[]): CourseProgressView {
  const p = calculateCourseProgress(lessons, rows);
  return p.completed < p.total && p.percent === 100 ? { ...p, percent: 99 } : p;
}

/** Indexes a snapshot once so that long learner lists stay cheap. */
export function indexLearning(s: AcademyStoreSnapshot) {
  const modules = new Map<string, typeof s.modules>();
  for (const m of [...s.modules].sort((a, b) => a.sortOrder - b.sortOrder)) modules.set(m.courseVersionId, [...(modules.get(m.courseVersionId) ?? []), m]);
  const byModule = new Map<string, LessonRecord[]>();
  for (const l of [...s.lessons].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const list = byModule.get(l.moduleId);
    if (list) list.push(l); else byModule.set(l.moduleId, [l]);
  }
  const versions = new Map(s.versions.map((v) => {
    const mods = modules.get(v.id) ?? [];
    const all = mods.flatMap((m) => byModule.get(m.id) ?? []);
    return [v.id, {
      version: v, mods, lessons: all.filter(isLearningLesson),
      hasExam: all.some((l) => l.template === "final_assessment"),
      validity: all.find((l) => l.template === "certificate_presentation")?.content.certificate?.validityMonths ?? 0,
    }];
  }));
  const progress = new Map<string, LessonProgressRecord[]>();
  for (const r of s.progress) {
    const list = progress.get(r.enrolmentId);
    if (list) list.push(r); else progress.set(r.enrolmentId, [r]);
  }
  // A converted learner and their driver are one person.
  const owner = new Map((s.learners ?? []).filter((l) => l.linkedDriverId).map((l) => [l.id, l.linkedDriverId!]));
  const personOf = (e: EnrolmentRecord) => e.driverId ?? (e.learnerId ? owner.get(e.learnerId) ?? e.learnerId : e.learnerKey);
  const enrolments = new Map<string, EnrolmentRecord[]>();
  for (const e of s.enrolments) {
    const k = personOf(e);
    enrolments.set(k, [...(enrolments.get(k) ?? []), e]);
  }
  const audit = new Map<string, typeof s.audit>();
  for (const a of s.audit) {
    const list = audit.get(a.objectId);
    if (list) list.push(a); else audit.set(a.objectId, [a]);
  }
  return { s, versions, byModule, progress, enrolments, personOf, audit };
}
type Index = ReturnType<typeof indexLearning>;

export function people(ix: Index): Person[] {
  const drivers: Person[] = (ix.s.drivers ?? []).map((d) => ({
    id: d.id, kind: "driver", displayName: d.displayName, status: d.status ?? "active", canSignIn: d.hasLogin ?? null,
    blocked: d.status === "inactive" ? "Inactive driver" : null,
  }));
  const learners: Person[] = (ix.s.learners ?? []).filter((l) => !l.linkedDriverId).map((l) => ({
    id: l.id, kind: "learner", displayName: l.displayName, status: l.status, canSignIn: l.hasLogin ?? null,
    blocked: l.status === "withdrawn" ? "Withdrawn learner" : null,
  }));
  const known = new Set([...drivers, ...learners].map((p) => p.id));
  // History of removed drivers stays visible.
  const gone: Person[] = [...ix.enrolments.keys()].filter((id) => !known.has(id)).map((id) => ({ id, kind: "driver", displayName: "Former driver", status: "removed", canSignIn: false, blocked: "No longer available" }));
  return [...drivers, ...learners, ...gone].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function enrolCourses(s: AcademyStoreSnapshot): EnrolCourse[] {
  return s.courses.flatMap((c) => {
    const v = c.status === "published" ? s.versions.find((x) => x.id === c.currentPublishedVersionId && x.status === "published") : null;
    return v ? [{ id: c.id, title: v.title, versionId: v.id, versionNumber: v.versionNumber }] : [];
  });
}

/** The most recently opened unfinished lesson, otherwise the next unfinished one after the last activity. */
export function resumeLesson(lessons: LessonRecord[], rows: LessonProgressRecord[]): string | null {
  const status = new Map(rows.map((r) => [r.lessonId, r.status]));
  const known = new Set(lessons.map((l) => l.id));
  const recent = rows.filter((r) => known.has(r.lessonId) && r.status !== "not_started").sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const open = recent.find((r) => r.status === "in_progress");
  if (open) return open.lessonId;
  const from = recent[0] ? lessons.findIndex((l) => l.id === recent[0].lessonId) + 1 : 0;
  return [...lessons.slice(from), ...lessons.slice(0, from)].find((l) => status.get(l.id) !== "completed")?.id ?? null;
}

function renewal(ix: Index, e: EnrolmentRecord, current: boolean, validity: number, now: number): Renewal {
  const r = (state: Renewal["state"], label: string, allowed = false, dueAt: string | null = null): Renewal => ({ state, label, dueAt, allowed });
  if (!current) return r("unavailable", "Replaced by a later cycle");
  if (isOpen(e.status)) return r("waiting", "Available after this cycle ends");
  const course = ix.s.courses.find((c) => c.id === e.courseId);
  if (course?.status !== "published" || !course.currentPublishedVersionId) return r("unavailable", "Course is not open for enrolment");
  if (e.status !== "completed") return r("available", "Can start a new cycle", true);
  if (!validity || !e.completedAt) return r("available", "No expiry. A new cycle is optional", true);
  const due = new Date(e.completedAt);
  due.setUTCMonth(due.getUTCMonth() + validity);
  const at = due.toISOString();
  if (due.getTime() <= now) return r("due", "Renewal due", true, at);
  if (due.getTime() - now <= 60 * 86_400_000) return r("due_soon", "Renewal due soon", true, at);
  return r("valid", "Valid", true, at);
}

export function enrolmentView(ix: Index, e: EnrolmentRecord, now = Date.now()): EnrolmentView {
  const v = ix.versions.get(e.courseVersionId);
  const lessons = v?.lessons ?? [];
  const rows = ix.progress.get(e.id) ?? [];
  const progress = learningProgress(lessons, rows);
  const hasExam = v?.hasExam ?? false;
  const started = rows.some((r) => r.status !== "not_started");
  const materialComplete = progress.total > 0 && progress.completed === progress.total;
  const stage: Stage = e.status === "completed" ? "completed" : !isOpen(e.status) ? "closed" : materialComplete ? "material_complete" : started ? "in_progress" : "not_started";
  const cycle = e.cycleNumber ?? 1;
  const current = !(ix.enrolments.get(ix.personOf(e)) ?? []).some((o) => o.courseId === e.courseId && (o.cycleNumber ?? 1) > cycle);
  return {
    id: e.id, courseId: e.courseId, courseTitle: v?.version.title ?? "Course", versionId: e.courseVersionId, versionNumber: v?.version.versionNumber ?? 1,
    cycleNumber: cycle, status: e.status, stage, started, materialComplete, examReady: hasExam && stage === "material_complete", hasExam, progress,
    enrolledAt: e.createdAt, completedAt: e.completedAt ?? null, lastActivityAt: latest(rows.map((r) => r.updatedAt)),
    resumeLessonId: isOpen(e.status) ? resumeLesson(lessons, rows) : null, current, renewal: renewal(ix, e, current, v?.validity ?? 0, now),
  };
}

export function enrolmentDetail(ix: Index, e: EnrolmentRecord, now = Date.now()): EnrolmentDetail {
  const rows = ix.progress.get(e.id) ?? [];
  const byLesson = new Map(rows.map((r) => [r.lessonId, r]));
  const modules = (ix.versions.get(e.courseVersionId)?.mods ?? []).flatMap((m) => {
    const lessons = (ix.byModule.get(m.id) ?? []).filter(isLearningLesson);
    if (!lessons.length) return [];
    const progress = learningProgress(lessons, rows);
    return [{ id: m.id, title: m.title.replace(/^\d+\s/, ""), completed: progress.completed === progress.total, progress,
      lessons: lessons.map((l) => ({ id: l.id, title: l.title, status: byLesson.get(l.id)?.status ?? "not_started" as LessonProgressStatus, completedAt: byLesson.get(l.id)?.completedAt ?? null })) }];
  });
  const history = [...(ix.audit.get(e.id) ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map((a) => {
    const mod = modules.find((m) => m.id === a.metadata?.moduleId);
    return { id: a.id, label: `${activityLabel(a.action, a.metadata ?? {})}${mod ? `: ${mod.title}` : ""}`, createdAt: a.createdAt };
  });
  return { ...enrolmentView(ix, e, now), modules, history };
}

export function matchesFilter(e: EnrolmentView, f: LearningFilter) {
  if (!f) return true;
  if (!e.current) return false;
  if (f === "renewal") return e.renewal.state === "due" || e.renewal.state === "due_soon";
  if (e.stage === "closed") return false;
  if (f === "enrolled") return true;
  if (f === "started") return e.started;
  if (f === "progressing") return e.stage === "in_progress";
  if (f === "material") return e.materialComplete;
  if (f === "exam") return e.examReady;
  return e.stage === "not_started";
}

/** Counts people, using the latest cycle of each course. */
export function learningCounts(rows: Array<Pick<LearnerRow, "enrolments">>, courseId = ""): LearningCounts {
  const n = (f: LearningFilter) => rows.filter((r) => r.enrolments.some((e) => (!courseId || e.courseId === courseId) && matchesFilter(e, f))).length;
  return { enrolled: n("enrolled"), started: n("started"), progressing: n("progressing"), material: n("material"), exam: n("exam") };
}

export function filterLearners(rows: LearnerRow[], q: { search?: string; kind?: string; status?: string; courseId?: string; filter?: LearningFilter }) {
  const search = (q.search ?? "").trim().toLowerCase();
  return rows.filter((r) => (!search || r.displayName.toLowerCase().includes(search)) && (!q.kind || r.kind === q.kind) && (!q.status || r.status === q.status)
    && ((!q.courseId && !q.filter) || r.enrolments.some((e) => (!q.courseId || e.courseId === q.courseId) && matchesFilter(e, q.filter ?? ""))));
}

export function learnerRows(ix: Index, now = Date.now()): LearnerRow[] {
  return people(ix).map((p) => {
    const enrolments = (ix.enrolments.get(p.id) ?? []).map((e) => enrolmentView(ix, e, now)).sort((a, b) => Date.parse(b.enrolledAt) - Date.parse(a.enrolledAt));
    return { ...p, enrolments, lastActivityAt: latest(enrolments.map((e) => e.lastActivityAt)) };
  });
}

export function learnerProfile(ix: Index, id: string, unavailable: string | null, now = Date.now()): LearnerProfile | null {
  const key = (ix.s.learners ?? []).find((l) => l.id === id)?.linkedDriverId ?? id;
  const person = people(ix).find((p) => p.id === key);
  if (!person) return null;
  const enrolments = (ix.enrolments.get(key) ?? []).map((e) => enrolmentDetail(ix, e, now)).sort((a, b) => Date.parse(b.enrolledAt) - Date.parse(a.enrolledAt) || b.cycleNumber - a.cycleNumber);
  return { ...person, converted: (ix.s.learners ?? []).some((l) => l.linkedDriverId === key), unavailable, courses: enrolCourses(ix.s), enrolments, lastActivityAt: latest(enrolments.map((e) => e.lastActivityAt)) };
}

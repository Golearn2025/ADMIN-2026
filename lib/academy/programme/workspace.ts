/** Client-safe view of a course programme and its readiness review. */
import type { MediaView, PlayerLessonView } from "../contracts";
import { playerExtras, toPlayerPractice } from "../assessment";
import { isProgrammeTemplate } from "../templates";
import { examPool, examProblems } from "./exam";
import { lessonMedia, photoStatus } from "./photos";
import type { PackageLesson, ReviewItem } from "./types";

export type WorkspaceSource = "package" | "course";
export type WorkspaceLesson = PackageLesson & { id: string; media: MediaView | null };
export type WorkspaceModule = { id: string; title: string; summary: string; lessons: WorkspaceLesson[] };

export type Workspace = {
  source: WorkspaceSource;
  courseId: string;
  courseCode: string;
  title: string;
  description: string;
  cover: MediaView | null;
  packageName: string | null;
  hasPackage: boolean;
  importedCount: number;
  canEdit: boolean;
  hosted: boolean;
  revision: string;
  modules: WorkspaceModule[];
  /** Package lessons absent from the saved course. */
  missing: Array<{ contentId: string; title: string; module: string }>;
  expectedQuestions: number;
};

export const allLessons = (w: Pick<Workspace, "modules">) => w.modules.flatMap((m) => m.lessons);
export const assessmentLesson = (w: Pick<Workspace, "modules">) => allLessons(w).find((l) => l.template === "final_assessment") ?? null;
export const certificateLesson = (w: Pick<Workspace, "modules">) => allLessons(w).find((l) => l.template === "certificate_presentation") ?? null;

export function formatMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

export function toPreviewLesson(w: Workspace, lesson: WorkspaceLesson): PlayerLessonView {
  const mod = w.modules.find((m) => m.lessons.some((l) => l.id === lesson.id))!;
  const c = lesson.content;
  return {
    id: lesson.id, courseId: w.courseId, courseTitle: w.title, moduleTitle: mod.title,
    number: mod.lessons.findIndex((l) => l.id === lesson.id) + 1, totalLessons: mod.lessons.length,
    title: lesson.title, template: lesson.template, minutes: lesson.minutes, icon: "shield",
    statement: c.statement, body: c.body, instructions: c.instructions, comparison: c.comparison,
    conversation: c.conversation, checklist: c.checklist, timeline: c.timeline, policy: c.policy,
    media: lessonMedia(lesson.media, c), practice: toPlayerPractice(c.practice), ...playerExtras(c),
    progress: { completed: 0, total: mod.lessons.length, percent: 0, label: "Preview" },
  };
}

function isEmpty(l: WorkspaceLesson) {
  const c = l.content;
  return !isProgrammeTemplate(l.template) && !c.statement && !c.body && !c.instructions.length && !c.comparison && !c.practice && !c.conversation && !c.checklist && !c.timeline && !c.policy;
}

export function reviewWorkspace(w: Workspace) {
  const lessons = allLessons(w);
  const learning = lessons.filter((l) => !isProgrammeTemplate(l.template));
  const assessment = assessmentLesson(w)?.content.assessment ?? null;
  const certificate = certificateLesson(w)?.content.certificate ?? null;
  const questions = assessment?.questions ?? [];
  const photos = lessons.map(photoStatus);
  const reviews: Array<ReviewItem & { lesson: WorkspaceLesson; module: string }> = w.modules.flatMap((m) =>
    m.lessons.flatMap((lesson) => (lesson.content.meta?.review ?? []).map((r) => ({ ...r, lesson, module: m.title })))
  );
  const open = reviews.filter((r) => r.status === "open");
  const gaps = [
    ...w.missing.map((m) => `${m.module}: ${m.title} has not been imported.`),
    ...w.modules.filter((m) => !m.lessons.length).map((m) => `${m.title} has no lessons.`),
    ...lessons.filter(isEmpty).map((l) => `${l.title} has no content.`),
  ];
  const temporary = photos.filter((p) => p === "temporary").length;
  const missingPhotos = photos.filter((p) => p === "missing").length;
  const assessmentProblems = assessment ? examProblems(questions, assessment.config, "official") : ["No final assessment has been added."];
  const simulationProblems = assessment ? examProblems(questions, assessment.config, "simulation") : ["No final assessment has been added."];
  if (assessment && questions.length < w.expectedQuestions) assessmentProblems.push(`${questions.length} of ${w.expectedQuestions} expected questions are present.`);
  const certificateProblems = !certificate ? ["No certificate has been added."] : certificate.approved ? [] : ["The certificate design and settings have not been approved."];
  const legal = open.filter((r) => r.kind === "legal").length;
  const policy = open.length - legal;
  const blockers = [
    ...(w.source === "package" ? ["This is the prepared package. Import it into the course first."] : []),
    ...(gaps.length ? [`${gaps.length} content gaps`] : []),
    ...(temporary + missingPhotos ? [`${temporary + missingPhotos} lessons need a permanent photograph`] : []),
    ...(policy ? [`${policy} unconfirmed policy or operational points`] : []),
    ...(legal ? [`${legal} legal points to verify`] : []),
    ...assessmentProblems,
    ...certificateProblems,
    "Official exams and certificates need the proposed database migration (005).",
  ];
  return {
    modules: w.modules.length,
    lessons: learning.length,
    minutes: lessons.reduce((s, l) => s + l.minutes, 0),
    gaps, reviews, legal, policy,
    photos: { permanent: photos.filter((p) => p === "permanent").length, temporary, missing: missingPhotos },
    questions: { total: questions.length, approved: questions.filter((q) => q.status === "approved").length, exam: examPool(questions, "simulation").length, critical: examPool(questions, "simulation").filter((q) => q.critical).length },
    assessmentProblems, simulationProblems, certificateProblems, blockers,
  };
}

/**
 * Publication readiness. Client-safe and pure. The same rules run again in
 * academy_publication_blockers (migration 006), which has the final say.
 */
import type { LessonContent } from "../domain";
import type { CourseStatus, CourseVersionStatus } from "../statuses";
import { isProgrammeTemplate } from "../templates";
import { validateLessonWrite } from "../validation/lesson";
import type { FieldError } from "../validation/shared";
import { examProblems } from "./exam";
import { photoStatus } from "./photos";
import { parseCertificate, parseConfig, parseQuestion } from "./validate";

type Lesson = { id: string; title: string; template: string; minutes: number; mediaId: string | null; content: LessonContent };
export type ReadinessInput = {
  courseId: string;
  title: string;
  category?: string;
  source: "package" | "course";
  modules: Array<{ id: string; title: string; lessons: Lesson[] }>;
  missing: Array<{ contentId: string; title: string; module: string }>;
  expectedQuestions: number;
  hasPackage?: boolean;
};

export type ReadinessIssue = { message: string; href: string };
export type ReadinessCheck = { id: string; label: string; summary: string; ok: boolean; issues: ReadinessIssue[] };

export type LifecycleView = {
  courseStatus: CourseStatus;
  versionId: string;
  versionNumber: number;
  versionStatus: CourseVersionStatus;
  draftVersionId: string | null;
  publishedVersionId: string | null;
  category: string;
  /** Covers the whole draft, including order and course details. */
  token: string;
  /** Why lifecycle actions are unavailable, or null. */
  unavailable: string | null;
  versions: Array<{ id: string; versionNumber: number; status: CourseVersionStatus; title: string; createdAt: string; publishedAt: string | null; contentHash: string | null; lessons: number; enrolments: number }>;
  history: Array<{ id: string; label: string; createdAt: string }>;
};

export const STATUS_LABEL: Record<CourseVersionStatus, string> = { draft: "Draft", published: "Published", superseded: "Superseded", archived: "Archived" };

export const reviewAnchor = (lessonId: string, reviewId: string) => `review-${lessonId}-${reviewId}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function lessonProblems(l: Lesson): string[] {
  if (isProgrammeTemplate(l.template)) return l.title.trim().length < 2 ? ["Enter a lesson title."] : [];
  const c = l.content;
  const result = validateLessonWrite({
    title: l.title, template: l.template, minutes: l.minutes, mediaId: l.mediaId ?? (l.template === "image" ? "pending" : null),
    statement: c.statement, body: c.body, instructions: c.instructions, comparison: c.comparison, practice: c.practice,
    conversation: c.conversation, checklist: c.checklist, timeline: c.timeline, policy: c.policy, questions: c.questions ?? [],
  });
  const problems = result.ok ? [] : result.errors.map((e) => e.message);
  const ids = [...(c.practice ? [c.practice] : []), ...(c.questions ?? [])].map((q) => q.id);
  if (new Set(ids).size !== ids.length) problems.push("Each question needs its own ID.");
  return problems;
}

export function readiness(w: ReadinessInput) {
  const base = `/academy/courses/${w.courseId}`;
  const tab = (s: string, q = "") => `${base}/programme/${s}?source=${w.source}${q ? `&${q}` : ""}`;
  const importHref = `${base}/programme/import?package=vl-foundation`;
  const lessons = w.modules.flatMap((m) => m.lessons);
  const learning = lessons.filter((l) => !isProgrammeTemplate(l.template));
  const assessment = lessons.find((l) => l.template === "final_assessment")?.content.assessment;
  const certificate = lessons.find((l) => l.template === "certificate_presentation")?.content.certificate;
  const needsProgramme = Boolean(w.hasPackage);
  const editHref = (l: Lesson) => (w.source === "package" ? importHref : `${base}?lesson=${encodeURIComponent(l.id)}`);
  const checks: ReadinessCheck[] = [];
  const add = (id: string, label: string, issues: ReadinessIssue[], ok: string, bad: string) =>
    checks.push({ id, label, issues, ok: !issues.length, summary: issues.length ? bad : ok });
  const messages = (run: (e: FieldError[]) => unknown, href: string) => {
    const errors: FieldError[] = [];
    run(errors);
    return errors.map((e) => ({ message: e.message, href }));
  };

  const course: ReadinessIssue[] = [];
  if (w.source === "package") course.push({ message: "This is the prepared package. Import it into the course first.", href: importHref });
  if (w.title.trim().length < 3 || w.title.trim().length > 120 || (w.category !== undefined && !w.category.trim())) course.push({ message: "Complete the course title and category.", href: base });
  if (!learning.length) course.push({ message: "The course has no lessons.", href: base });
  for (const m of w.missing) course.push({ message: `${m.module}: ${m.title} has not been imported.`, href: importHref });
  add("course", "Course content", course, `${plural(learning.length, "lesson")} in ${plural(w.modules.length, "module")}`, w.source === "package" ? course[0].message : w.missing.length ? `${plural(w.missing.length, "lesson")} not imported` : course[0]?.message ?? "");

  const modules = w.modules.filter((m) => !m.lessons.length || m.title.trim().length < 2).map((m) => ({ message: m.lessons.length ? "A module needs a title." : `${m.title} has no lessons.`, href: base }));
  add("modules", "Modules", modules, "Every module has lessons", `${plural(modules.length, "incomplete module")}`);

  const incomplete = lessons.flatMap((l) => { const p = lessonProblems(l); return p.length ? [{ message: `${l.title}: ${p[0]}`, href: editHref(l) }] : []; });
  add("lessons", "Lessons", incomplete, "Every lesson is complete", `${plural(incomplete.length, "incomplete lesson")}`);

  const photos = lessons.filter((l) => ["temporary", "missing"].includes(photoStatus(l))).map((l) => ({ message: l.title, href: tab("photos", `go=${encodeURIComponent(l.id)}`) }));
  add("photos", "Permanent photographs", photos, "No temporary or missing photographs", `${plural(photos.length, "lesson")} ${photos.length === 1 ? "needs" : "need"} a permanent photograph`);

  const reviews = lessons.flatMap((l) => (l.content.meta?.review ?? []).filter((r) => r.status !== "confirmed").map((r) => ({
    message: `${r.kind === "legal" ? "Legal" : r.kind === "policy" ? "Policy" : "Operations"} · ${l.title}: ${r.note}`,
    href: `${tab("review", `go=${encodeURIComponent(reviewAnchor(l.id, r.id))}`)}#${reviewAnchor(l.id, r.id)}`,
  })));
  add("reviews", "Review decisions", reviews, "Every review point is confirmed", `${plural(reviews.length, "review point")} to confirm`);

  const bank: ReadinessIssue[] = [];
  const exam: ReadinessIssue[] = [];
  if (assessment) {
    const qs = assessment.questions ?? [];
    for (const q of qs) bank.push(...messages((e) => parseQuestion(q, e), tab("questions", `go=${encodeURIComponent(q.id)}`)).slice(0, 1));
    const configErrors = messages((e) => parseConfig(assessment.config, e), tab("assessment"));
    exam.push(...configErrors);
    if (!configErrors.length) {
      for (const p of examProblems(qs, assessment.config, "official")) bank.push({ message: p, href: tab("questions", `go=${p.includes("critical") ? "critical" : "exam"}`) });
    }
    if (qs.length < w.expectedQuestions) bank.push({ message: `${qs.length} of ${w.expectedQuestions} expected questions are present.`, href: tab("questions") });
  } else if (needsProgramme) exam.push({ message: "No final assessment has been added.", href: importHref });
  else if (certificate) exam.push({ message: "A certificate needs a final assessment.", href: `${base}/programme/import` });
  add("bank", "Question bank", bank, assessment ? `${assessment.questions.filter((q) => q.status === "approved").length} of ${assessment.questions.length} questions approved` : "No question bank needed", bank[0]?.message ?? "");
  add("exam", "Exam configuration", exam, assessment ? `${assessment.config.questionCount} questions, ${assessment.config.passMarkPercent}% to pass, ${assessment.config.timeLimitMinutes} min` : "No final exam in this course", exam[0]?.message ?? "");

  const cert: ReadinessIssue[] = [];
  if (certificate) {
    cert.push(...messages((e) => parseCertificate(certificate, e), tab("certificate")));
    if (certificate.approved !== true) cert.push({ message: "The certificate design and settings have not been approved.", href: tab("certificate") });
  } else if (needsProgramme) cert.push({ message: "No certificate has been added.", href: importHref });
  add("certificate", "Certificate configuration", cert, certificate ? `Approved, ${certificate.validityMonths ? `valid for ${certificate.validityMonths} months` : "no expiry"}` : "No certificate in this course", cert[0]?.message ?? "");

  const failing = checks.filter((c) => !c.ok);
  return { checks, ready: !failing.length, blockers: failing.map((c) => c.summary), issues: failing.reduce((n, c) => n + c.issues.length, 0) };
}

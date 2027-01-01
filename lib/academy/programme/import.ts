/** Content package validation, planning, application and export. Works on snapshots; no I/O. */
import { createHash } from "crypto";
import type { AcademyStoreSnapshot, CourseRecord, CourseVersionRecord, LessonContent, LessonRecord, ModuleRecord, PracticeDefinition } from "../domain";
import { isObjectPosition } from "../media-library/framing";
import { appendAudit } from "../services/helpers";
import { isImplementedLessonTemplate, isLessonTemplateId, isProgrammeTemplate, type LessonTemplateId } from "../templates";
import { normaliseLessonContent, validateLessonWrite } from "../validation/lesson";
import { asTrimmedString } from "../validation/shared";
import { bankLesson, resolveQuestions, sameQuestion, syncBank } from "./bank";
import { NEUTRAL_PHOTO, photoStatus, temporaryPhoto } from "./photos";
import { PACKAGE_FORMAT, type AssessmentProgramme, type BankQuestion, type CertificateSettings, type ContentPackage, type PackageLesson, type PackageModule } from "./types";
import { CONTENT_ID, record } from "./validate";

export type ImportIssue = { where: string; message: string };

const LIMITS: Array<[(c: Record<string, unknown>) => unknown, number, string]> = [
  [(c) => c.instructions, 12, "key points"],
  [(c) => record(c.comparison).doItems, 8, "Do examples"],
  [(c) => record(c.comparison).dontItems, 8, "Don't examples"],
  [(c) => record(c.practice).answers, 6, "answers"],
  [(c) => record(c.conversation).turns, 12, "conversation lines"],
  [(c) => record(c.checklist).items, 12, "checklist items"],
  [(c) => record(c.timeline).steps, 10, "steps"],
  [(c) => record(c.policy).rules, 12, "rules"],
];

export function validatePackageLesson(raw: Record<string, unknown>): { lesson: PackageLesson | null; errors: string[] } {
  const contentId = asTrimmedString(raw.contentId);
  const content = record(raw.content);
  const errors: string[] = [];
  if (!CONTENT_ID.test(contentId)) errors.push("contentId must be 2–100 letters, numbers, dots, dashes or underscores.");
  if (!isLessonTemplateId(raw.template)) errors.push(`Unknown template "${String(raw.template)}".`);
  if (typeof raw.minutes !== "number" || raw.minutes < 1 || raw.minutes > 180) errors.push("minutes must be a number from 1 to 180.");
  for (const [get, max, label] of LIMITS) {
    const list = get(content);
    if (Array.isArray(list) && list.length > max) errors.push(`Use at most ${max} ${label}.`);
  }
  if (errors.length) return { lesson: null, errors };
  const template = raw.template as LessonTemplateId;
  const meta = { ...record(content.meta), contentId };
  delete (meta as Record<string, unknown>).importHash;
  const mediaId = asTrimmedString(raw.mediaId) || null;
  if (template === "image" && !mediaId && !record(meta).temporaryPhoto) (meta as Record<string, unknown>).temporaryPhoto = temporaryPhoto(NEUTRAL_PHOTO);
  const result = validateLessonWrite(
    { ...content, title: raw.title, template, minutes: raw.minutes, mediaId, icon: "shield" },
    undefined,
    { meta, assessment: content.assessment, certificate: content.certificate } as Partial<LessonContent>
  );
  if (!result.ok) return { lesson: null, errors: [...new Set(result.errors.map((e) => e.message))] };
  return {
    errors,
    lesson: {
      contentId, title: result.value.title, template, minutes: result.value.minutes, mediaId,
      ...(mediaId && isObjectPosition(raw.mediaObjectPosition) ? { mediaObjectPosition: raw.mediaObjectPosition } : {}),
      content: result.value.content,
    },
  };
}

/** Accepts a full package, a single module, a list of lessons or a single lesson. */
export function parsePackage(input: unknown): { pkg: ContentPackage | null; errors: ImportIssue[] } {
  const errors: ImportIssue[] = [];
  let raw = record(input);
  if (Array.isArray(input)) raw = { modules: [{ lessons: input }] };
  else if (!raw.modules && Array.isArray(raw.lessons)) raw = { modules: [raw] };
  else if (!raw.modules && raw.contentId) raw = { modules: [{ lessons: [raw] }] };
  else if (raw.format !== PACKAGE_FORMAT || raw.schemaVersion !== 1) {
    return { pkg: null, errors: [{ where: "File", message: `Expected format "${PACKAGE_FORMAT}" with schemaVersion 1, a module, or one or more lessons.` }] };
  }
  const modulesRaw = Array.isArray(raw.modules) ? raw.modules : [];
  if (!modulesRaw.length || modulesRaw.length > 50) return { pkg: null, errors: [{ where: "File", message: "Provide between 1 and 50 modules." }] };

  const ids = new Set<string>();
  const keys = new Set<string>();
  const special = new Set<string>();
  let total = 0;
  const modules = modulesRaw.map((item, m): PackageModule => {
    const mod = record(item);
    const key = asTrimmedString(mod.key) || `module-${m + 1}`;
    const title = asTrimmedString(mod.title);
    const where = title || `Module ${m + 1}`;
    if (!CONTENT_ID.test(key) || keys.has(key)) errors.push({ where, message: "Module key is invalid or repeated." });
    keys.add(key);
    if (title && (title.length < 2 || title.length > 120)) errors.push({ where, message: "Module title must be 2–120 characters." });
    const lessonsRaw = Array.isArray(mod.lessons) ? mod.lessons : [];
    total += lessonsRaw.length;
    if (total > 500) return { key, title, summary: "", lessons: [] };
    const lessons = lessonsRaw.flatMap((entry, l) => {
      const row = record(entry);
      const label = `${where} / ${asTrimmedString(row.title) || `Lesson ${l + 1}`}`;
      const parsed = validatePackageLesson(row);
      parsed.errors.forEach((message) => errors.push({ where: label, message }));
      if (!parsed.lesson) return [];
      if (ids.has(parsed.lesson.contentId)) errors.push({ where: label, message: `contentId ${parsed.lesson.contentId} is repeated.` });
      ids.add(parsed.lesson.contentId);
      if (isProgrammeTemplate(parsed.lesson.template)) {
        if (special.has(parsed.lesson.template)) errors.push({ where: label, message: "A course can have only one assessment and one certificate." });
        special.add(parsed.lesson.template);
      }
      return [parsed.lesson];
    });
    const replacesSummary = asTrimmedString(mod.replacesSummary);
    return {
      key, title, summary: asTrimmedString(mod.summary).slice(0, 1000),
      ...(Number.isInteger(mod.position) && (mod.position as number) > 0 ? { position: mod.position as number } : {}),
      ...(replacesSummary ? { replacesSummary } : {}),
      lessons,
    };
  });
  if (total === 0) errors.push({ where: "File", message: "The file contains no lessons." });
  if (total > 500) errors.push({ where: "File", message: "Import at most 500 lessons at a time." });
  if (errors.length) return { pkg: null, errors: errors.slice(0, 100) };
  const course = raw.course ? record(raw.course) : null;
  return {
    errors,
    pkg: {
      format: PACKAGE_FORMAT, schemaVersion: 1,
      id: asTrimmedString(raw.id).slice(0, 100) || "custom-import",
      name: asTrimmedString(raw.name).slice(0, 150) || "Custom import",
      version: asTrimmedString(raw.version).slice(0, 30) || "1",
      course: course ? { code: asTrimmedString(course.code) || null, title: asTrimmedString(course.title), description: asTrimmedString(course.description) } : null,
      modules,
    },
  };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).filter((k) => (value as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}
export const fingerprint = (value: unknown) => createHash("sha256").update(canonical(value)).digest("hex").slice(0, 32);

export function stableUuid(...parts: string[]) {
  const h = createHash("sha256").update(parts.join("\u0000")).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const COMPARED: Array<[string, (l: Comparable) => unknown]> = [
  ["Title", (l) => l.title],
  ["Template", (l) => l.template],
  ["Duration", (l) => l.minutes],
  ["Objective", (l) => l.content.objective ?? null],
  ["Key message", (l) => l.content.statement],
  ["Text", (l) => l.content.body],
  ["Key points", (l) => l.content.instructions],
  ["Do and Don't", (l) => l.content.comparison],
  ["Question", (l) => comparablePractice(l.content.practice)],
  ["Further questions", (l) => (l.content.questions ?? []).map(comparablePractice)],
  ["Conversation", (l) => l.content.conversation],
  ["Checklist", (l) => l.content.checklist],
  ["Timeline", (l) => l.content.timeline],
  ["Rules", (l) => l.content.policy],
  ["Assessment rules", (l) => l.content.assessment?.config ?? null],
  ["Question bank", (l) => l.content.assessment?.questions ?? null],
  ["Certificate", (l) => l.content.certificate ?? null],
];
type Comparable = Pick<PackageLesson, "title" | "template" | "minutes" | "content">;

/** The editor fills a blank model answer with the correct answer, so both forms are equal. */
function comparablePractice(p: PracticeDefinition | null) {
  return p && { ...p, approvedReply: p.approvedReply || p.answers.find((a) => a.id === p.correctAnswerId)?.label || null };
}

/** Photography and review decisions are excluded: replacing content never discards them. */
export function lessonHash(lesson: Comparable) {
  const result = isImplementedLessonTemplate(lesson.template)
    ? validateLessonWrite({ ...lesson.content, title: lesson.title, template: lesson.template, minutes: lesson.minutes, mediaId: "x" }, undefined, {})
    : null;
  const normal: Comparable = result?.ok ? result.value : { ...lesson, content: normaliseLessonContent(lesson.content) };
  return fingerprint(COMPARED.map(([, get]) => get(normal)));
}

function describe(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) {
    if (value.length > 12 && record(value[0]).correctOptionId) return `${value.length} questions (${value.filter((q) => record(q).status === "approved").length} approved)`;
    return value.map(describe).filter(Boolean).join("\n");
  }
  const plain = ["title", "body", "text", "label", "prompt", "speaker", "feedback"];
  return Object.entries(value)
    .filter(([k, v]) => v != null && !/^id$|Id$|^required$|^tone$/.test(k) && !(k === "label" && "prompt" in value))
    .map(([k, v]) => (typeof v === "object" || plain.includes(k) ? describe(v) : `${k}: ${describe(v)}`))
    .filter(Boolean).join(" · ");
}

export type PlanStatus = "new" | "identical" | "changed" | "edited";
export type PlanLesson = {
  contentId: string; title: string; template: LessonTemplateId; minutes: number; status: PlanStatus;
  existingId: string | null; matchedBy: "id" | "title" | "type" | null; photo: ReturnType<typeof photoStatus>;
  differences: Array<{ field: string; current: string; incoming: string }>;
};
export type PlanModule = { key: string; title: string; targetId: string | null; targetTitle: string; matchedBy: string; lessons: PlanLesson[] };
export type ImportPlan = { token: string; canImport: boolean; warnings: ImportIssue[]; modules: PlanModule[] };

const norm = (s: string) => s.replace(/^\s*\d+[.)\s-]+/, "").replace(/&/g, "and").replace(/\s+/g, " ").trim().toLowerCase();

export type ImportTarget = { snapshot: AcademyStoreSnapshot; course: CourseRecord; version: CourseVersionRecord };

function resolveMedia(lesson: PackageLesson, target: ImportTarget, warnings?: ImportIssue[]): PackageLesson {
  const meta = { ...lesson.content.meta };
  let { mediaId, mediaObjectPosition } = lesson;
  if (mediaId && !target.snapshot.media.some((m) => m.id === mediaId)) {
    warnings?.push({ where: lesson.title, message: "The linked photograph is not in this Media Library. A temporary image will be used." });
    mediaId = null;
    mediaObjectPosition = null;
    if (lesson.template === "image") meta.temporaryPhoto ??= temporaryPhoto(NEUTRAL_PHOTO);
  }
  if (mediaId) delete meta.temporaryPhoto;
  return { ...lesson, mediaId, mediaObjectPosition: mediaObjectPosition ?? null, content: { ...lesson.content, meta } };
}

/** Keeps every saved question. Only untouched questions take the incoming version; new IDs are added. */
export function mergeAssessment(current: AssessmentProgramme, incoming: AssessmentProgramme, untouched: boolean): AssessmentProgramme {
  const next = new Map(incoming.questions.map((q) => [q.id, q]));
  const known = new Set(current.questions.map((q) => q.id));
  const questions = current.questions.map((q) => {
    const other = next.get(q.id);
    return untouched && other && q.version === 1 && q.status === "draft" && !sameQuestion(q, other) ? { ...other, practice: q.practice || other.practice } : q;
  });
  return { config: untouched ? incoming.config : current.config, questions: [...questions, ...incoming.questions.filter((q) => !known.has(q.id))] };
}

function mergeCertificate(current: CertificateSettings, incoming: CertificateSettings, untouched: boolean): CertificateSettings {
  return untouched && !current.approved ? incoming : current;
}

/** What replacing `current` with `incoming` would save. */
function merged(current: LessonRecord, incoming: PackageLesson, bank: Map<string, BankQuestion> | null): PackageLesson {
  const untouched = current.content.meta?.importHash === lessonHash(current);
  const content = { ...incoming.content };
  let minutes = incoming.minutes;
  if (content.assessment && current.content.assessment) {
    content.assessment = mergeAssessment(current.content.assessment, content.assessment, untouched);
    if (!untouched) minutes = current.minutes;
  }
  if (content.certificate && current.content.certificate) content.certificate = mergeCertificate(current.content.certificate, content.certificate, untouched);
  return { ...incoming, minutes, content: bank && incoming.template === "knowledge_check" ? resolveQuestions(content, bank) : content };
}

/** The bank that will apply after this import, as far as saved questions are concerned. */
function targetBank(pkg: ContentPackage, target: ImportTarget): Map<string, BankQuestion> | null {
  const current = bankLesson(target.snapshot.lessons, target.version.id)?.content.assessment;
  const incoming = pkg.modules.flatMap((m) => m.lessons).find((l) => l.content.assessment)?.content.assessment;
  if (!current && !incoming) return null;
  return new Map([...(incoming?.questions ?? []), ...(current?.questions ?? [])].map((q) => [q.id, q]));
}

export function planImport(pkg: ContentPackage, target: ImportTarget, targetModuleId?: string | null): ImportPlan {
  const { snapshot, course, version } = target;
  const warnings: ImportIssue[] = [];
  const modules = snapshot.modules.filter((m) => m.courseVersionId === version.id).sort((a, b) => a.sortOrder - b.sortOrder);
  const lessons = snapshot.lessons.filter((l) => l.courseVersionId === version.id);
  const sameCourse = Boolean(pkg.course?.code && pkg.course.code === course.code);
  const canImport = version.status === "draft";
  if (!canImport) warnings.push({ where: "Course", message: "This course has no draft version. Published content cannot be changed." });
  if (pkg.course?.code && !sameCourse) warnings.push({ where: "Course", message: `This content was prepared for course ${pkg.course.code}. You are importing into ${course.code}.` });
  const forced = targetModuleId ? modules.find((m) => m.id === targetModuleId) : undefined;
  const used = new Set<string>();
  const claimed = new Set<string>();
  const bank = targetBank(pkg, target);
  const hasBank = Boolean(bankLesson(lessons, version.id));
  if (hasBank && pkg.modules.some((m) => m.lessons.some((l) => l.template === "knowledge_check" || l.template === "final_assessment"))) {
    warnings.push({ where: "Question bank", message: "Replacing a lesson keeps your edited and approved questions, exam rules and certificate settings. Only new questions are added." });
  }

  const planned = pkg.modules.map((mod): PlanModule => {
    const ids = new Set(mod.lessons.map((l) => l.contentId));
    let matchedBy = "new";
    let match: ModuleRecord | undefined = forced;
    if (match) matchedBy = "chosen";
    const free = modules.filter((m) => !used.has(m.id));
    if (!match) {
      match = free.find((m) => lessons.some((l) => l.moduleId === m.id && ids.has(l.content.meta?.contentId ?? "")));
      if (match) matchedBy = "content";
    }
    if (!match && mod.title) {
      match = free.find((m) => norm(m.title) === norm(mod.title));
      if (match) matchedBy = "title";
    }
    if (!match && sameCourse && mod.position && free.includes(modules[mod.position - 1])) {
      match = modules[mod.position - 1];
      matchedBy = "position";
      warnings.push({ where: mod.title, message: `Matched by position to the renamed module "${match.title}".` });
    }
    if (match) used.add(match.id);
    const inModule = lessons.filter((l) => l.moduleId === match?.id);

    const rows = mod.lessons.map((source): PlanLesson => {
      let incoming = resolveMedia(source, target, warnings);
      const open = (l: LessonRecord) => !claimed.has(l.id);
      let matchedByLesson: PlanLesson["matchedBy"] = "id";
      let existing = lessons.find((l) => open(l) && l.content.meta?.contentId === source.contentId);
      if (!existing && isProgrammeTemplate(source.template)) {
        existing = lessons.find((l) => open(l) && l.template === source.template);
        matchedByLesson = "type";
      }
      if (!existing) {
        existing = inModule.find((l) => open(l) && !l.content.meta?.contentId && norm(l.title) === norm(source.title));
        matchedByLesson = "title";
      }
      const base = { contentId: source.contentId, title: source.title, template: source.template, minutes: source.minutes };
      if (!existing) return { ...base, status: "new", existingId: null, matchedBy: null, photo: photoStatus(incoming), differences: [] };
      claimed.add(existing.id);
      const current = existing;
      incoming = merged(current, incoming, hasBank ? bank : null);
      const currentHash = lessonHash(current);
      const same = currentHash === lessonHash(incoming);
      const untouched = current.content.meta?.importHash === currentHash;
      const a = { ...current, content: normaliseLessonContent(current.content) };
      return {
        ...base,
        status: same ? "identical" : untouched ? "changed" : "edited",
        existingId: current.id, matchedBy: matchedByLesson,
        photo: photoStatus(current.mediaId ? current : incoming),
        differences: same ? [] : COMPARED.filter(([, get]) => canonical(get(a)) !== canonical(get(incoming))).map(([field, get]) => {
          let [x, y] = [describe(get(a)), describe(get(incoming))];
          if (x === y) [x, y] = [`${x} (current version)`, `${y} (different content)`];
          if (field === "Question bank") [x, y] = [`${current.content.assessment?.questions.length ?? 0} questions`, `${incoming.content.assessment?.questions.length ?? 0} questions after merging. Saved questions are kept.`];
          return { field, current: x, incoming: y };
        }),
      };
    });
    return { key: mod.key, title: mod.title || match?.title || "Imported lessons", targetId: match?.id ?? null, targetTitle: match?.title ?? (mod.title || "Imported lessons"), matchedBy, lessons: rows };
  });

  const token = fingerprint({ pkg, version: version.id, status: version.status, modules, lessons: lessons.map((l) => [l.id, l.moduleId, l.sortOrder, l.updatedAt, l.mediaId, lessonHash(l), l.content.meta]), targetModuleId: targetModuleId ?? null });
  return { token, canImport, warnings, modules: planned };
}

export type ImportSelection = { add: string[]; replace: string[]; link?: boolean };
export type ImportOutcome = { contentId: string; title: string; module: string; outcome: "added" | "replaced" | "linked" | "skipped" | "failed"; lessonId: string | null };

/** Mutates the snapshot. Existing lessons change only when explicitly listed in `replace`. */
export function applyImport(pkg: ContentPackage, target: ImportTarget, plan: ImportPlan, selection: ImportSelection, actor: string, now: string): ImportOutcome[] {
  if (!plan.canImport || target.version.status !== "draft") throw new Error("Only draft versions accept imports.");
  const { snapshot, version } = target;
  const add = new Set(selection.add);
  const replace = new Set(selection.replace);
  const outcomes: ImportOutcome[] = [];
  const bank = bankLesson(snapshot.lessons, version.id) ? targetBank(pkg, target) : null;
  let nextModule = Math.max(0, ...snapshot.modules.filter((m) => m.courseVersionId === version.id).map((m) => m.sortOrder));

  pkg.modules.forEach((mod, i) => {
    const planned = plan.modules[i];
    let moduleId = planned.targetId;
    const stamp = (lesson: PackageLesson): LessonContent => {
      const content = structuredClone(lesson.content);
      content.meta = { ...content.meta, contentId: lesson.contentId, packageId: pkg.id, packageVersion: pkg.version, importHash: lessonHash(lesson) };
      return content;
    };
    mod.lessons.forEach((source, j) => {
      const row = planned.lessons[j];
      const done = (outcome: ImportOutcome["outcome"], lessonId: string | null) => outcomes.push({ contentId: source.contentId, title: source.title, module: planned.targetTitle, outcome, lessonId });
      const incoming = resolveMedia(source, target);
      if (row.status === "new") {
        if (!add.has(source.contentId)) return void done("skipped", null);
        if (!moduleId) {
          moduleId = stableUuid(version.id, "module", pkg.id, mod.key);
          snapshot.modules.push({ id: moduleId, courseVersionId: version.id, title: planned.targetTitle, summary: mod.summary, sortOrder: ++nextModule });
        }
        const existingModule = snapshot.modules.find((m) => m.id === moduleId)!;
        if (mod.replacesSummary && existingModule.summary === mod.replacesSummary) existingModule.summary = mod.summary;
        const sortOrder = Math.max(0, ...snapshot.lessons.filter((l) => l.moduleId === moduleId).map((l) => l.sortOrder)) + 1;
        const id = stableUuid(version.id, "lesson", source.contentId);
        snapshot.lessons.push({
          id, moduleId, courseVersionId: version.id, title: incoming.title, template: incoming.template, minutes: incoming.minutes,
          icon: "shield", mediaId: incoming.mediaId, ...(incoming.mediaObjectPosition ? { mediaObjectPosition: incoming.mediaObjectPosition } : {}),
          sortOrder, content: stamp(incoming), createdAt: now, updatedAt: now,
        });
        return void done("added", id);
      }
      const lesson = snapshot.lessons.find((l) => l.id === row.existingId)!;
      const old = lesson.content.meta ?? {};
      if (row.status !== "identical" && replace.has(source.contentId)) {
        const result = merged(lesson, incoming, bank);
        const content = stamp(result);
        // Merged results that differ from the package stay marked as edited.
        content.meta!.importHash = lessonHash(incoming);
        if (old.review?.length) {
          const kept = new Map(old.review.map((r) => [r.id, r]));
          const review = (content.meta!.review ?? []).map((r) => (kept.get(r.id)?.note === r.note ? kept.get(r.id)! : r));
          const ids = new Set(review.map((r) => r.id));
          content.meta!.review = [...review, ...old.review.filter((r) => !ids.has(r.id))];
        }
        if (lesson.mediaId) delete content.meta!.temporaryPhoto;
        else {
          if (old.temporaryPhoto) content.meta!.temporaryPhoto = old.temporaryPhoto;
          if (incoming.mediaId && !old.temporaryPhoto) {
            lesson.mediaId = incoming.mediaId;
            if (incoming.mediaObjectPosition) lesson.mediaObjectPosition = incoming.mediaObjectPosition;
          }
        }
        if (old.photoSuggestion) content.meta!.photoSuggestion = old.photoSuggestion;
        Object.assign(lesson, { title: incoming.title, template: incoming.template, minutes: result.minutes, content, updatedAt: now });
        return void done("replaced", lesson.id);
      }
      if (!old.contentId && (add.size || replace.size || selection.link)) {
        // Adopt a hand-saved lesson so later imports recognise it even after renaming. Its text is untouched.
        const meta = stamp(incoming).meta!;
        if (row.status !== "identical") delete meta.importHash;
        lesson.content = { ...lesson.content, meta: { ...meta, ...old } };
        lesson.updatedAt = now;
        return void done("linked", lesson.id);
      }
      done("skipped", lesson.id);
    });
  });

  const count = (o: string) => outcomes.filter((x) => x.outcome === o).length;
  if (count("added") + count("replaced") + count("linked")) {
    syncBank(snapshot, version.id, { now });
    syncDuration(snapshot, version);
    appendAudit(snapshot, { actor, action: "course.import", objectType: "course_version", objectId: version.id, metadata: { package: pkg.id, version: pkg.version, added: count("added"), replaced: count("replaced"), linked: count("linked"), skipped: count("skipped") } });
  }
  return outcomes;
}

export function syncDuration(snapshot: AcademyStoreSnapshot, version: CourseVersionRecord) {
  const total = snapshot.lessons.filter((l) => l.courseVersionId === version.id).reduce((sum, l) => sum + l.minutes, 0);
  if (total > 0) version.estimatedDurationMinutes = Math.min(total, 1440);
}

export function toPackageLesson(lesson: LessonRecord): PackageLesson {
  const contentId = lesson.content.meta?.contentId ?? `lesson-${lesson.id}`.slice(0, 100);
  const content = structuredClone(normaliseLessonContent(lesson.content));
  content.meta = { ...content.meta, contentId };
  delete content.meta.importHash;
  return { contentId, title: lesson.title, template: lesson.template, minutes: lesson.minutes, mediaId: lesson.mediaId, ...(lesson.mediaObjectPosition ? { mediaObjectPosition: lesson.mediaObjectPosition } : {}), content };
}

export function exportCourse({ snapshot, course, version }: ImportTarget, filter?: { moduleId?: string | null; lessonId?: string | null }): ContentPackage {
  const modules = snapshot.modules
    .filter((m) => m.courseVersionId === version.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m, i) => ({
      id: m.id,
      mod: {
        key: `module-${m.id}`.slice(0, 100), title: m.title.replace(/^\d+\s/, ""), summary: m.summary, position: i + 1,
        lessons: snapshot.lessons.filter((l) => l.moduleId === m.id && (!filter?.lessonId || l.id === filter.lessonId)).sort((a, b) => a.sortOrder - b.sortOrder).map(toPackageLesson),
      },
    }))
    .filter((m) => (!filter?.moduleId || m.id === filter.moduleId) && m.mod.lessons.length)
    .map((m) => m.mod);
  return {
    format: PACKAGE_FORMAT, schemaVersion: 1, id: `export-${course.code}`, name: `${version.title} (export)`, version: String(version.versionNumber),
    course: { code: course.code, title: version.title, description: version.description }, modules,
  };
}

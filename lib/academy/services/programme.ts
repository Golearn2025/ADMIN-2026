import { randomInt } from "crypto";
import { BUILT_IN_PACKAGES, builtInPackage } from "../content/foundation";
import type { AcademyStoreSnapshot, LessonRecord } from "../domain";
import type { AcademyAccessContext } from "../facade";
import { isAcademyHostedRepositoryEnabled } from "../gate";
import { createUuid, nowIso } from "../ids";
import { resolveOptionalMedia } from "../media";
import { isObjectPosition } from "../media-library/framing";
import { AttemptLedger, attemptView, ExamError } from "../programme/exam";
import { applyImport, exportCourse, fingerprint, parsePackage, planImport, syncDuration, toPackageLesson, type ImportIssue, type ImportOutcome, type ImportTarget } from "../programme/import";
import { temporaryAsset } from "../programme/photos";
import type { AssessmentProgramme, ContentPackage, LessonMeta } from "../programme/types";
import { parseCertificate, parseConfig, parseQuestion } from "../programme/validate";
import type { Workspace, WorkspaceModule, WorkspaceSource } from "../programme/workspace";
import { getAcademyRepository } from "../repository";
import { persistHostedImport } from "../repository/supabase-commands";
import { academyCommandContext, academyUsesDatabase, getAcademyCommandRepository } from "../runtime";
import { isProgrammeTemplate } from "../templates";
import { asTrimmedString, type FieldError } from "../validation/shared";
import { AcademyServiceError, appendAudit, lessonsForVersion, workingVersion } from "./helpers";

type Store = { read(): Promise<AcademyStoreSnapshot>; write(before: AcademyStoreSnapshot, after: AcademyStoreSnapshot, versionId: string): Promise<void>; hosted: boolean; scoped: boolean };

function store(ctx: AcademyAccessContext): Store {
  if (!academyUsesDatabase()) {
    return { read: async () => getAcademyRepository().read(), write: async (_, after) => getAcademyRepository().write(after), hosted: false, scoped: false };
  }
  const repo = getAcademyCommandRepository();
  const c = academyCommandContext(ctx.organizationId, ctx.actorUserId);
  const hosted = isAcademyHostedRepositoryEnabled();
  return {
    hosted, scoped: true,
    read: () => repo.readSnapshot(c),
    write: (before, after, versionId) => (hosted ? persistHostedImport(c, before, after, versionId) : repo.persistCatalog(c, before, after)),
  };
}

async function load(ctx: AcademyAccessContext, courseId: string) {
  const db = store(ctx);
  const snapshot = await db.read();
  const course = snapshot.courses.find((c) => c.id === courseId && (!db.scoped || c.organizationId === ctx.organizationId));
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  return { db, target: { snapshot, course, version: workingVersion(snapshot, course) } as ImportTarget };
}

const globals = globalThis as unknown as { __academyLocks?: Set<string>; __academySims?: Map<string, { ledger: AttemptLedger; used: number }> };
const locks = (globals.__academyLocks ??= new Set());
const sims = (globals.__academySims ??= new Map());

async function exclusive<T>(courseId: string, run: () => Promise<T>): Promise<T> {
  if (locks.has(courseId)) throw new AcademyServiceError("Another change to this course is being saved. Wait a moment and try again.", 409);
  locks.add(courseId);
  try {
    return await run();
  } finally {
    locks.delete(courseId);
  }
}

const clean = (t: string) => t.replace(/^\d+\s/, "");
const packageFor = (code: string) => builtInPackage(BUILT_IN_PACKAGES.find((p) => p.courseCode === code)?.id);
const revisionOf = (t: ImportTarget) => fingerprint(lessonsForVersion(t.snapshot, t.version.id).map((l) => [l.id, l.updatedAt, l.title, l.minutes, l.mediaId, l.mediaObjectPosition, l.content]));

function buildWorkspace(t: ImportTarget, hosted: boolean, requested?: string | null): Workspace {
  const { snapshot, course, version } = t;
  const saved = lessonsForVersion(snapshot, version.id);
  const pkg = packageFor(course.code);
  const importedCount = saved.filter((l) => l.content.meta?.contentId).length;
  const source: WorkspaceSource = pkg && (requested === "package" || (requested !== "course" && !importedCount)) ? "package" : "course";
  const media = (id: string | null, pos?: string | null) => resolveOptionalMedia(id, snapshot.media, pos);
  let modules: WorkspaceModule[];
  let missing: Workspace["missing"] = [];
  if (source === "package" && pkg) {
    modules = pkg.modules.map((m) => ({
      id: m.key, title: m.title, summary: m.summary,
      lessons: m.lessons.map((l) => {
        const view = media(l.mediaId, l.mediaObjectPosition);
        return { ...l, id: l.contentId, mediaId: view && !view.missing ? l.mediaId : null, media: view && !view.missing ? view : null };
      }),
    }));
  } else {
    modules = snapshot.modules.filter((m) => m.courseVersionId === version.id).sort((a, b) => a.sortOrder - b.sortOrder).map((m) => ({
      id: m.id, title: clean(m.title), summary: m.summary,
      lessons: saved.filter((l) => l.moduleId === m.id).map((l) => ({ ...toPackageLesson(l), id: l.id, media: media(l.mediaId, l.mediaObjectPosition) })),
    }));
    if (pkg) missing = planImport(pkg, t).modules.flatMap((m) => m.lessons.filter((l) => l.status === "new").map((l) => ({ contentId: l.contentId, title: l.title, module: m.title })));
  }
  return {
    source, courseId: course.id, courseCode: course.code, title: version.title,
    description: (source === "package" && pkg?.course?.description) || version.description,
    cover: media(version.coverMediaId, version.coverObjectPosition),
    packageName: pkg?.name ?? null, hasPackage: Boolean(pkg), importedCount,
    canEdit: source === "course" && version.status === "draft", hosted,
    revision: source === "course" ? revisionOf(t) : "package",
    modules, missing, expectedQuestions: pkg ? 120 : 0,
  };
}

export async function getWorkspace(ctx: AcademyAccessContext, courseId: string, source?: string | null) {
  const { db, target } = await load(ctx, courseId);
  return buildWorkspace(target, db.hosted, source);
}

function check(errors: FieldError[]) {
  if (errors.length) throw new AcademyServiceError(errors[0].message, 400, errors);
}

/** Applies one owner edit to the draft. */
export function applyWorkspaceEdit(t: ImportTarget, body: Record<string, unknown>, actor: string) {
  if (t.version.status !== "draft") throw new AcademyServiceError("Published course versions cannot be edited.", 409);
  if (body.revision !== revisionOf(t)) throw new AcademyServiceError("This course changed in another window. Reload the page and try again.", 409);
  const lessons = lessonsForVersion(t.snapshot, t.version.id);
  const find = (test: (l: LessonRecord) => boolean) => {
    const lesson = lessons.find(test);
    if (!lesson) throw new AcademyServiceError("Lesson not found. Import the content first.", 404);
    return lesson;
  };
  const errors: FieldError[] = [];
  const now = nowIso();
  let lesson: LessonRecord;
  let detail: string | null = null;
  const setMeta = (l: LessonRecord, meta: LessonMeta) => { l.content = { ...l.content, meta }; };
  const bank = () => {
    lesson = find((l) => l.template === "final_assessment");
    return lesson.content.assessment as AssessmentProgramme;
  };

  switch (body.action) {
    case "photo": {
      lesson = find((l) => l.id === body.lessonId);
      const meta = { ...lesson.content.meta };
      const mediaId = asTrimmedString(body.mediaId);
      const position = isObjectPosition(body.objectPosition) ? body.objectPosition : null;
      if (mediaId) {
        if (!t.snapshot.media.some((m) => m.id === mediaId)) throw new AcademyServiceError("This photograph is not available for this course.", 400);
        lesson.mediaId = mediaId;
        lesson.mediaObjectPosition = position;
        delete meta.temporaryPhoto;
      } else {
        const asset = temporaryAsset(body.asset);
        if (!asset) throw new AcademyServiceError("Choose a photograph.", 400);
        lesson.mediaId = null;
        if (lesson.mediaObjectPosition) lesson.mediaObjectPosition = null;
        meta.temporaryPhoto = { asset: asset.key, objectPosition: position ?? asset.objectPosition };
      }
      if (body.suggestion !== undefined) {
        const s = asTrimmedString(body.suggestion).slice(0, 600);
        if (s) meta.photoSuggestion = s;
        else delete meta.photoSuggestion;
      }
      setMeta(lesson, meta);
      break;
    }
    case "review": {
      lesson = find((l) => l.id === body.lessonId);
      const items = lesson.content.meta?.review ?? [];
      if (!items.some((r) => r.id === body.reviewId)) throw new AcademyServiceError("Review point not found.", 404);
      const resolution = asTrimmedString(body.resolution).slice(0, 600);
      setMeta(lesson, { ...lesson.content.meta, review: items.map((r) => (r.id === body.reviewId ? { id: r.id, kind: r.kind, note: r.note, status: body.confirmed ? "confirmed" : "open", ...(resolution ? { resolution } : {}) } : r)) });
      detail = String(body.reviewId);
      break;
    }
    case "question": {
      const a = bank();
      const next = parseQuestion(body.question, errors);
      check(errors);
      const old = a.questions.find((q) => q.id === next.id);
      if (!old && a.questions.length >= 1000) throw new AcademyServiceError("The question bank is full.", 400);
      const contentChanged = old && fingerprint({ ...old, status: 0, version: 0 }) !== fingerprint({ ...next, status: 0, version: 0 });
      next.version = old ? old.version + (contentChanged ? 1 : 0) : 1;
      a.questions = old ? a.questions.map((q) => (q.id === next.id ? next : q)) : [...a.questions, next];
      detail = next.id;
      break;
    }
    case "approve-questions": {
      const a = bank();
      const ids = new Set(Array.isArray(body.ids) ? body.ids : []);
      a.questions = a.questions.map((q) => (ids.has(q.id) ? { ...q, status: body.approved === false ? "draft" : "approved" } : q));
      detail = String(ids.size);
      break;
    }
    case "delete-question": {
      const a = bank();
      a.questions = a.questions.filter((q) => q.id !== body.id);
      detail = String(body.id);
      break;
    }
    case "config": {
      const a = bank();
      a.config = parseConfig(body.config, errors);
      check(errors);
      lesson!.minutes = a.config.timeLimitMinutes;
      syncDuration(t.snapshot, t.version);
      break;
    }
    case "certificate": {
      lesson = find((l) => l.template === "certificate_presentation");
      lesson.content.certificate = parseCertificate(body.certificate, errors);
      check(errors);
      break;
    }
    case "intro": {
      lesson = find((l) => l.id === body.lessonId && isProgrammeTemplate(l.template));
      lesson.content.statement = asTrimmedString(body.statement).slice(0, 300) || null;
      lesson.content.body = asTrimmedString(body.body).slice(0, 3000) || null;
      break;
    }
    default:
      throw new AcademyServiceError("Unknown action.", 400);
  }
  lesson!.updatedAt = now;
  appendAudit(t.snapshot, { actor, action: `programme.${body.action}`, objectType: "lesson", objectId: lesson!.id, metadata: { detail } });
}

export function editWorkspace(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  return exclusive(courseId, async () => {
    const { db, target } = await load(ctx, courseId);
    const before = structuredClone(target.snapshot);
    applyWorkspaceEdit(target, body, ctx.actorUserId);
    try {
      await db.write(before, target.snapshot, target.version.id);
    } catch {
      throw new AcademyServiceError("The change could not be saved. Reload the page and try again.", 409);
    }
    return getWorkspace(ctx, courseId, "course");
  });
}

function sourcePackage(body: Record<string, unknown>): { pkg: ContentPackage | null; errors: ImportIssue[] } {
  if (body.packageId) {
    const pkg = builtInPackage(body.packageId);
    if (!pkg) throw new AcademyServiceError("Package not found.", 404);
    return parsePackage(pkg);
  }
  return parsePackage(body.content);
}

export async function importContext(ctx: AcademyAccessContext, courseId: string) {
  const { db, target } = await load(ctx, courseId);
  return {
    courseTitle: target.version.title, hosted: db.hosted, canEdit: target.version.status === "draft",
    packages: BUILT_IN_PACKAGES.map((p) => ({ ...p, matches: p.courseCode === target.course.code })),
    modules: target.snapshot.modules.filter((m) => m.courseVersionId === target.version.id).sort((a, b) => a.sortOrder - b.sortOrder).map((m) => ({ id: m.id, title: clean(m.title) })),
  };
}

export async function previewImport(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  const { target } = await load(ctx, courseId);
  const { pkg, errors } = sourcePackage(body);
  if (!pkg) return { errors, plan: null, workspace: null };
  const plan = planImport(pkg, target, asTrimmedString(body.targetModuleId) || null);
  const workspace: Workspace = {
    ...buildWorkspace(target, false, "course"), source: "package", canEdit: false, missing: [],
    modules: pkg.modules.map((m, i) => ({
      id: m.key, title: clean(plan.modules[i].targetTitle), summary: m.summary,
      lessons: m.lessons.map((l) => {
        const view = resolveOptionalMedia(l.mediaId, target.snapshot.media, l.mediaObjectPosition);
        return { ...l, id: l.contentId, media: view && !view.missing ? view : null };
      }),
    })),
  };
  return { errors, plan, workspace, name: pkg.name };
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function confirmImport(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  if (body.confirmed !== true) throw new AcademyServiceError("Confirm the import before saving.", 400);
  return exclusive(courseId, async () => {
    const { db, target } = await load(ctx, courseId);
    const { pkg, errors } = sourcePackage(body);
    if (!pkg) throw new AcademyServiceError(errors[0]?.message ?? "Invalid content.", 400);
    const plan = planImport(pkg, target, asTrimmedString(body.targetModuleId) || null);
    if (!plan.canImport) throw new AcademyServiceError("Published course versions cannot be changed.", 409);
    if (body.token !== plan.token) throw new AcademyServiceError("The course changed after this preview. Review the import again.", 409);
    const before = structuredClone(target.snapshot);
    let outcomes: ImportOutcome[] = applyImport(pkg, target, plan, { add: strings(body.add), replace: strings(body.replace), link: body.link === true }, ctx.actorUserId, nowIso());
    let error: string | null = null;
    try {
      await db.write(before, target.snapshot, target.version.id);
    } catch {
      error = "The import stopped part-way. Lessons already saved are kept. Run the import again to add the rest.";
      const after = (await load(ctx, courseId)).target;
      outcomes = outcomes.map((o) => {
        if (o.outcome === "skipped") return o;
        const saved = after.snapshot.lessons.find((l) => l.id === o.lessonId);
        const wanted = target.snapshot.lessons.find((l) => l.id === o.lessonId);
        const ok = saved && fingerprint(saved.content.meta) === fingerprint(wanted?.content.meta) && saved.title === wanted?.title;
        return ok ? o : { ...o, outcome: "failed" as const, lessonId: saved ? saved.id : null };
      });
    }
    const duration = lessonsForVersion(target.snapshot, target.version.id).reduce((s, l) => s + l.minutes, 0);
    return { outcomes, error, duration, atomic: !db.hosted };
  });
}

export async function exportContent(ctx: AcademyAccessContext, courseId: string, filter: { moduleId?: string | null; lessonId?: string | null; source?: string | null }) {
  const { target } = await load(ctx, courseId);
  return (filter.source === "package" && packageFor(target.course.code)) || exportCourse(target, filter);
}

/** Admin exam simulation. Attempts live only in server memory and never touch the database. */
export async function simulateExam(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  const session = asTrimmedString(body.session);
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(session)) throw new AcademyServiceError("Invalid simulation session.", 400);
  const key = `${ctx.organizationId}:${ctx.actorUserId}:${courseId}:${body.source === "package" ? "p" : "c"}:${session}`;
  const now = Date.now();
  for (const [k, v] of sims) if (now - v.used > 4 * 3_600_000) sims.delete(k);
  let entry = sims.get(key);
  if (!entry) {
    if (sims.size > 200) sims.delete(sims.keys().next().value!);
    entry = { ledger: new AttemptLedger("simulation", key), used: now };
    sims.set(key, entry);
  }
  entry.used = now;
  const ledger = entry.ledger;
  const state = () => {
    const active = ledger.active(now);
    return { attempt: active ? attemptView(active, now) : null, history: ledger.history(now) };
  };
  try {
    switch (body.action) {
      case "state":
        return state();
      case "start":
      case "pass":
      case "fail": {
        let attempt = ledger.active(now);
        if (!attempt) {
          const w = await getWorkspace(ctx, courseId, asTrimmedString(body.source));
          const a = w.modules.flatMap((m) => m.lessons).find((l) => l.template === "final_assessment")?.content.assessment;
          if (!a) throw new ExamError("This course has no final assessment.");
          attempt = ledger.start(createUuid(), a.questions, a.config, now, randomInt(2 ** 31));
        }
        if (body.action === "start") return state();
        return { result: ledger.simulate(attempt.id, body.action, now), ...state() };
      }
      case "answer":
        ledger.answer(body.attemptId, body.questionId, body.optionId, body.flagged, now);
        return { saved: true };
      case "submit": {
        const result = ledger.submit(body.attemptId, now);
        return { result, ...state() };
      }
      case "reset":
        sims.delete(key);
        return { attempt: null, history: [] };
      default:
        throw new ExamError("Unknown action.");
    }
  } catch (error) {
    if (error instanceof ExamError) throw new AcademyServiceError(error.message, 409);
    throw error;
  }
}

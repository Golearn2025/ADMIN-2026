import { randomInt } from "crypto";
import { BUILT_IN_PACKAGES, builtInPackage } from "../content/foundation";
import type { AcademyStoreSnapshot, LessonRecord } from "../domain";
import type { AcademyAccessContext } from "../facade";
import { isAcademyHostedRepositoryEnabled } from "../gate";
import { contentHashForVersion } from "../hash";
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
import { applyHostedImport, findHostedImport, hostedContentReady, saveHostedDraft, type DraftImportResult } from "../repository/supabase-commands";
import { detachQuestion, sameQuestion, syncBank } from "../programme/bank";
import { academyCommandContext, academyUsesDatabase, getAcademyCommandRepository } from "../runtime";
import { isProgrammeTemplate } from "../templates";
import { asTrimmedString, type FieldError } from "../validation/shared";
import { readiness, type LifecycleView } from "../programme/readiness";
import { activityLabel } from "./activity";
import { lifecycleStore } from "./lifecycle-store";
import { AcademyServiceError, appendAudit, lessonsForVersion, workingVersion } from "./helpers";

type ImportRequest = { key: string; fingerprint: string; imported: Map<string, "replaced" | "linked">; outcome: ImportOutcome[] };
type Store = {
  read(): Promise<AcademyStoreSnapshot>;
  write(before: AcademyStoreSnapshot, after: AcademyStoreSnapshot, versionId: string): Promise<void>;
  ready(): Promise<boolean>;
  findImport(key: string, fingerprint: string): Promise<DraftImportResult | null>;
  applyImport(before: AcademyStoreSnapshot, after: AcademyStoreSnapshot, versionId: string, request: ImportRequest): Promise<DraftImportResult | null>;
  hosted: boolean; scoped: boolean;
};

export const MIGRATION_PENDING = "Saving imported content is paused until the Academy content migration is approved and applied. You can still preview everything.";

function store(ctx: AcademyAccessContext): Store {
  if (!academyUsesDatabase()) {
    const write = async (_: AcademyStoreSnapshot, after: AcademyStoreSnapshot) => getAcademyRepository().write(after);
    return { read: async () => getAcademyRepository().read(), write, ready: async () => true, findImport: async () => null, applyImport: async (b, a) => (await write(b, a), null), hosted: false, scoped: false };
  }
  const repo = getAcademyCommandRepository();
  const c = academyCommandContext(ctx.organizationId, ctx.actorUserId);
  const hosted = isAcademyHostedRepositoryEnabled();
  return {
    hosted, scoped: true,
    read: () => repo.readSnapshot(c),
    write: (before, after, versionId) => (hosted ? saveHostedDraft(c, before, after, versionId, true) : repo.persistCatalog(c, before, after)),
    ready: async () => !hosted || hostedContentReady(),
    findImport: async (key, fp) => (hosted ? findHostedImport(c, key, fp) : null),
    applyImport: async (before, after, versionId, request) => {
      if (hosted) return applyHostedImport(c, { before, after, versionId, ...request });
      await repo.persistCatalog(c, before, after);
      return null;
    },
  };
}

async function load(ctx: AcademyAccessContext, courseId: string, versionId?: string | null) {
  const db = store(ctx);
  const snapshot = await db.read();
  const course = snapshot.courses.find((c) => c.id === courseId && (!db.scoped || c.organizationId === ctx.organizationId));
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = versionId ? snapshot.versions.find((v) => v.id === versionId && v.courseId === course.id) : workingVersion(snapshot, course);
  if (!version) throw new AcademyServiceError("Course version not found.", 404);
  return { db, target: { snapshot, course, version } as ImportTarget };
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
    canEdit: source === "course" && editable(t), hosted,
    revision: source === "course" ? revisionOf(t) : "package",
    modules, missing, expectedQuestions: pkg ? 120 : 0,
  };
}

const editable = (t: ImportTarget) => t.version.status === "draft" && t.course.status !== "archived";

const publicationToken = (t: ImportTarget) => fingerprint([
  t.course.status, t.course.currentPublishedVersionId, t.version.id, t.version.updatedAt, contentHashForVersion(t.version, t.snapshot.modules, t.snapshot.lessons),
  lessonsForVersion(t.snapshot, t.version.id).map((l) => [l.id, l.updatedAt, l.icon]),
]);

const LIFECYCLE_ACTIONS = new Set(["course.create", "course.publish", "course.supersede", "course.new_draft", "course.archive"]);

function lifecycleOf(t: ImportTarget, unavailable: string | null): LifecycleView {
  const { snapshot: s, course: c, version: v } = t;
  const versions = s.versions.filter((x) => x.courseId === c.id).sort((a, b) => b.versionNumber - a.versionNumber);
  const ids = new Set([c.id, ...versions.map((x) => x.id)]);
  return {
    courseStatus: c.status, versionId: v.id, versionNumber: v.versionNumber, versionStatus: v.status,
    draftVersionId: c.currentDraftVersionId, publishedVersionId: c.currentPublishedVersionId, category: v.category,
    token: publicationToken(t), unavailable,
    versions: versions.map((x) => ({
      id: x.id, versionNumber: x.versionNumber, status: x.status, title: x.title, createdAt: x.createdAt, publishedAt: x.publishedAt, contentHash: x.contentHash,
      lessons: s.lessons.filter((l) => l.courseVersionId === x.id).length, enrolments: s.enrolments.filter((e) => e.courseVersionId === x.id).length,
    })),
    history: s.audit.filter((a) => LIFECYCLE_ACTIONS.has(a.action) && ids.has(a.objectId)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((a) => ({ id: a.id, label: activityLabel(a.action, a.metadata ?? {}), createdAt: a.createdAt })),
  };
}

export async function getWorkspace(ctx: AcademyAccessContext, courseId: string, source?: string | null, versionId?: string | null) {
  const { db, target } = await load(ctx, courseId, versionId);
  const unavailable = await lifecycleStore(ctx.organizationId, ctx.actorUserId).unavailable();
  return { ...buildWorkspace(target, db.hosted, versionId ? "course" : source), lifecycle: lifecycleOf(target, unavailable) } as Workspace;
}

const readinessOf = (t: ImportTarget) => readiness({ ...buildWorkspace(t, false, "course"), category: t.version.category });

/** Publication blockers of every open draft, for the overview. */
export function draftBlockers(snapshot: AcademyStoreSnapshot) {
  return snapshot.courses.flatMap((course) => {
    const version = snapshot.versions.find((v) => v.id === course.currentDraftVersionId);
    if (!version || course.status === "archived") return [];
    const r = readinessOf({ snapshot, course, version });
    return [{ courseId: course.id, title: version.title, versionNumber: version.versionNumber, blockers: r.checks.filter((c) => !c.ok).map((c) => ({ label: c.summary, href: c.issues.length === 1 ? c.issues[0].href : `/academy/courses/${course.id}/programme/review?source=course&go=check-${c.id}` })) }];
  });
}

/** Publish, create the next draft or archive. Every rule is checked here and again in the database. */
export function changeLifecycle(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  return exclusive(courseId, async () => {
    if (body.confirmed !== true) throw new AcademyServiceError("Confirm this action first.", 400);
    const { target } = await load(ctx, courseId);
    const store = lifecycleStore(ctx.organizationId, ctx.actorUserId);
    const reason = await store.unavailable();
    if (reason) throw new AcademyServiceError(reason, 503);
    const { course, version, snapshot } = target;
    if (course.status === "archived") throw new AcademyServiceError("This course is archived.", 409);
    if (body.versionId !== version.id) throw new AcademyServiceError("This course changed in another window. Reload the page and try again.", 409);
    switch (body.action) {
      case "publish": {
        if (version.status !== "draft") throw new AcademyServiceError("This version is already published.", 409);
        if (body.token !== publicationToken(target)) throw new AcademyServiceError("This course changed after you reviewed it. Reload the page and review it again.", 409);
        const r = readinessOf(target);
        if (!r.ready) throw new AcademyServiceError(`This course cannot be published yet: ${r.blockers.join("; ")}`, 422, r.checks.filter((c) => !c.ok).map((c) => ({ field: c.id, message: c.summary })));
        await store.publish(snapshot, course.id, version.id);
        break;
      }
      case "new-draft":
        await store.newDraft(course.id, version.id);
        break;
      case "archive":
        await store.archive(course.id, version.id);
        break;
      default:
        throw new AcademyServiceError("Unknown action.", 400);
    }
    return getWorkspace(ctx, courseId, "course");
  });
}

function check(errors: FieldError[]) {
  if (errors.length) throw new AcademyServiceError(errors[0].message, 400, errors);
}

/** Applies one owner edit to the draft. */
export function applyWorkspaceEdit(t: ImportTarget, body: Record<string, unknown>, actor: string) {
  if (t.course.status === "archived") throw new AcademyServiceError("Archived courses cannot be changed.", 409);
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
      const contentChanged = old && !sameQuestion(old, next);
      next.version = old ? old.version + (contentChanged ? 1 : 0) : 1;
      if (old?.practice && !next.practice) detachQuestion(t.snapshot, t.version.id, next.id, now);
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
      detachQuestion(t.snapshot, t.version.id, String(body.id), now);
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
  syncBank(t.snapshot, t.version.id, { now });
  appendAudit(t.snapshot, { actor, action: `programme.${body.action}`, objectType: "lesson", objectId: lesson!.id, metadata: { detail } });
}

export function editWorkspace(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  return exclusive(courseId, async () => {
    const { db, target } = await load(ctx, courseId);
    if (!(await db.ready())) throw new AcademyServiceError(MIGRATION_PENDING, 503);
    const before = structuredClone(target.snapshot);
    applyWorkspaceEdit(target, body, ctx.actorUserId);
    try {
      await db.write(before, target.snapshot, target.version.id);
    } catch (error) {
      if (error instanceof AcademyServiceError) throw error;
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
    courseTitle: target.version.title, hosted: db.hosted, pending: (await db.ready()) ? null : MIGRATION_PENDING, canEdit: editable(target),
    packages: BUILT_IN_PACKAGES.map((p) => ({ ...p, matches: p.courseCode === target.course.code })),
    modules: target.snapshot.modules.filter((m) => m.courseVersionId === target.version.id).sort((a, b) => a.sortOrder - b.sortOrder).map((m) => ({ id: m.id, title: clean(m.title) })),
  };
}

export async function previewImport(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  const { db, target } = await load(ctx, courseId);
  const { pkg, errors } = sourcePackage(body);
  if (!pkg) return { errors, plan: null, workspace: null };
  const plan = planImport(pkg, target, asTrimmedString(body.targetModuleId) || null);
  if (target.course.status === "archived") plan.canImport = false;
  if (!(await db.ready())) {
    plan.canImport = false;
    plan.warnings.unshift({ where: "Import paused", message: MIGRATION_PENDING });
  }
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
    if (!(await db.ready())) throw new AcademyServiceError(MIGRATION_PENDING, 503);
    const targetModuleId = asTrimmedString(body.targetModuleId) || null;
    const selection = { add: strings(body.add), replace: strings(body.replace), link: body.link === true };
    // The same confirmed preview always maps to the same key, so a retry returns the first result.
    const fp = fingerprint({ courseId, version: target.version.id, token: body.token, pkg, targetModuleId, add: [...selection.add].sort(), replace: [...selection.replace].sort(), link: selection.link });
    const key = `import-${fp}`;
    const replay = (r: DraftImportResult) => ({ outcomes: r.outcome as ImportOutcome[], error: null, duration: r.duration, atomic: true, replayed: r.replayed });
    const earlier = await db.findImport(key, fp);
    if (earlier) return replay(earlier);

    if (target.course.status === "archived") throw new AcademyServiceError("Archived courses cannot be changed.", 409);
    const plan = planImport(pkg, target, targetModuleId);
    if (!plan.canImport) throw new AcademyServiceError("Published course versions cannot be changed.", 409);
    if (body.token !== plan.token) throw new AcademyServiceError("The course changed after this preview. Review the import again.", 409);
    const before = structuredClone(target.snapshot);
    const outcomes = applyImport(pkg, target, plan, selection, ctx.actorUserId, nowIso());
    const duration = lessonsForVersion(target.snapshot, target.version.id).reduce((s, l) => s + l.minutes, 0);
    if (outcomes.every((o) => o.outcome === "skipped")) return { outcomes, error: null, duration, atomic: true, replayed: false };
    const imported = new Map<string, "replaced" | "linked">();
    for (const o of outcomes) if (o.lessonId && (o.outcome === "replaced" || o.outcome === "linked")) imported.set(o.lessonId, o.outcome);
    try {
      const saved = await db.applyImport(before, target.snapshot, target.version.id, { key, fingerprint: fp, imported, outcome: outcomes });
      if (saved) return replay(saved);
    } catch (error) {
      if (error instanceof AcademyServiceError) throw error;
      console.error("Academy import failed", error instanceof Error ? error.message : error);
      throw new AcademyServiceError("The import could not be confirmed. It is saved in full or not at all. Try again; it will not be imported twice.", 500);
    }
    return { outcomes, error: null, duration, atomic: true, replayed: false };
  });
}

export async function exportContent(ctx: AcademyAccessContext, courseId: string, filter: { moduleId?: string | null; lessonId?: string | null; source?: string | null; versionId?: string | null }) {
  const { target } = await load(ctx, courseId, filter.versionId);
  return (filter.source === "package" && packageFor(target.course.code)) || exportCourse(target, filter);
}

/** Admin exam simulation. Attempts live only in server memory and never touch the database. */
export async function simulateExam(ctx: AcademyAccessContext, courseId: string, body: Record<string, unknown>) {
  const session = asTrimmedString(body.session);
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(session)) throw new AcademyServiceError("Invalid simulation session.", 400);
  const key = `${ctx.organizationId}:${ctx.actorUserId}:${courseId}:${body.source === "package" ? "p" : "c"}:${asTrimmedString(body.versionId)}:${session}`;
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
          const w = await getWorkspace(ctx, courseId, asTrimmedString(body.source), asTrimmedString(body.versionId) || null);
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

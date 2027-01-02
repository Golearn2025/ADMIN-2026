/** Builds the payload of academy_save_draft and academy_apply_import (migration 005). Pure. */
import type { AcademyStoreSnapshot, CourseVersionRecord, LessonRecord, ModuleRecord } from "../domain";
import { isUuid } from "../identity";
import { focalFromObjectPosition } from "../media-library/framing";
import { bankIndex, storedContent } from "../programme/bank";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const focal = (mediaId: string | null, position?: string | null) => (mediaId && position ? focalFromObjectPosition(position) : { x: null, y: null });

const moduleRow = (m: ModuleRecord) => ({ id: m.id, title: m.title, summary: m.summary, sort_order: m.sortOrder });

function versionRow(v: CourseVersionRecord) {
  const f = focal(v.coverMediaId, v.coverObjectPosition);
  return {
    title: v.title, description: v.description, cover_media_id: v.coverMediaId, cover_focal_x: f.x, cover_focal_y: f.y,
    category: v.category, audience: v.audience, estimated_duration_minutes: v.estimatedDurationMinutes, required: v.required, language: v.language,
  };
}

function lessonRows(lessons: LessonRecord[], versionId: string) {
  const own = lessons.filter((l) => l.courseVersionId === versionId);
  const bank = bankIndex(own).get(versionId);
  return new Map(own.map((l) => {
    const f = focal(l.mediaId, l.mediaObjectPosition);
    return [l.id, {
      id: l.id, module_id: l.moduleId, title: l.title, template: l.template, minutes: l.minutes, icon: l.icon,
      media_id: l.mediaId, media_focal_x: f.x, media_focal_y: f.y, sort_order: l.sortOrder, content: storedContent(l, bank),
    }];
  }));
}

export type DraftChangeOptions = {
  /** Require the whole draft to be unchanged. */
  exact?: boolean;
  /** Import outcome per lesson ID. Switches the payload to import operations. */
  imported?: Map<string, "replaced" | "linked">;
};

/** Import outcomes mapped to the operations accepted by academy_write_draft. */
const IMPORT_OPS = { replaced: "replace", linked: "link" } as const;

export function buildDraftChanges(before: AcademyStoreSnapshot, after: AcademyStoreSnapshot, versionId: string, opts: DraftChangeOptions = {}) {
  const oldVersion = before.versions.find((v) => v.id === versionId);
  const version = after.versions.find((v) => v.id === versionId);
  if (!oldVersion || !version || oldVersion.status !== "draft" || version.status !== "draft") throw new Error("Only draft versions can be changed.");

  const oldModules = before.modules.filter((m) => m.courseVersionId === versionId);
  const oldLessons = before.lessons.filter((l) => l.courseVersionId === versionId);
  const known = new Map(oldModules.map((m) => [m.id, moduleRow(m)]));
  const modules = after.modules.filter((m) => m.courseVersionId === versionId).flatMap((m) => {
    const row = moduleRow(m);
    const old = known.get(m.id);
    return old && same(old, row) ? [] : [{ ...row, op: old ? "update" : "add" }];
  });

  const was = lessonRows(before.lessons, versionId);
  const now = lessonRows(after.lessons, versionId);
  const lessons: Array<Record<string, unknown> & { id: string; op: string; template: string }> = [];
  for (const [id, row] of was) if (!now.has(id)) lessons.push({ id, op: "delete", template: row.template });
  for (const [id, row] of now) {
    const old = was.get(id);
    if (!old) lessons.push({ ...row, op: "add" });
    else if (!same(old, row)) {
      const outcome = opts.imported?.get(id);
      lessons.push({ ...row, op: !opts.imported ? "update" : outcome ? IMPORT_OPS[outcome] : "sync" });
    }
  }

  const touchesBank = lessons.some((l) => [l.template, was.get(l.id)?.template].some((t) => t === "knowledge_check" || t === "final_assessment"));
  const exact = Boolean(opts.exact || opts.imported || touchesBank);
  const touched = new Set([...modules, ...lessons].map((x) => x.id));
  const patch = same(versionRow(oldVersion), versionRow(version)) ? null : versionRow(version);
  const audit = new Set(before.audit.map((a) => a.id));

  return {
    expected: {
      exact,
      ...(patch ? { version_updated_at: oldVersion.updatedAt } : {}),
      modules: oldModules.filter((m) => exact || touched.has(m.id)).map(moduleRow),
      lessons: oldLessons.filter((l) => exact || touched.has(l.id)).map((l) => ({ id: l.id, updated_at: l.updatedAt })),
    },
    version: patch,
    modules,
    lessons,
    audit: after.audit.filter((a) => !audit.has(a.id) && isUuid(a.objectId)).map((a) => ({ action: a.action, object_type: a.objectType, object_id: a.objectId, metadata: a.metadata })),
  };
}

/** The single existing draft a Studio change applies to, or null when it creates a course. */
export function changedDraft(before: AcademyStoreSnapshot, after: AcademyStoreSnapshot): string | null {
  const versions = new Map(before.versions.map((v) => [v.id, v]));
  for (const v of after.versions) {
    if (v.status !== (versions.get(v.id)?.status ?? "draft")) throw new Error("Publishing is not available.");
  }
  if (after.versions.some((v) => !versions.has(v.id))) return null;
  const ids = new Set<string>();
  for (const v of after.versions) if (!same(versionRow(v), versionRow(versions.get(v.id)!))) ids.add(v.id);
  const diff = <T extends { id: string; courseVersionId: string }>(a: T[], b: T[]) => {
    const x = new Map(a.map((i) => [i.id, i]));
    const y = new Map(b.map((i) => [i.id, i]));
    for (const i of [...a, ...b]) if (!same(x.get(i.id), y.get(i.id))) ids.add(i.courseVersionId);
  };
  diff(before.modules, after.modules);
  diff(before.lessons, after.lessons);
  if (ids.size > 1) throw new Error("A change can affect only one course.");
  return [...ids][0] ?? null;
}

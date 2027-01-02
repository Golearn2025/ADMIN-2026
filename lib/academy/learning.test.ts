import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { academyOverview } from "./facade";
import { filterLearners, indexLearning, isLearningLesson, learnerProfile, learnerRows, learningCounts } from "./learning";
import { checkQuestions } from "./programme/bank";
import { reviewWorkspace } from "./programme/workspace";
import { createSupabaseAcademyCommandRepository, hostedLifecycleCommand, hostedLifecycleReady, readHostedLearnerSnapshot } from "./repository/supabase-commands";
import { lessonsForVersion } from "./services/helpers";
import { assertMyMedia, changeEnrolments, getLearnerProfile, getLearning, getMyCourse, listMyCourses, openMyLesson, recordMyProgress, type EnrolOutcome, type LearnerCompletion } from "./services/learning";
import { updateLesson } from "./services/lessons";
import { editWorkspace } from "./services/programme";
import { createSupabaseMediaBackend } from "./media-library/supabase-backend";
import { readAll } from "./repository/read-all";
import { listLessons } from "./services/lessons";
import { learningFixture } from "./testing/learning-fixture";

const status = (n: number) => (e: any) => e.status === n;
const who = (personId: string) => ({ organizationId: "org", authUserId: "auth", personId });
const ada = who("driver-ada-cole"), ben = who("driver-ben-hart");

describe("Academy step 2 (simulated store)", () => {
  let f: Awaited<ReturnType<typeof learningFixture>>;
  const enrol = async (personIds: string[], extra: object = {}) => (await changeEnrolments(f.ctx, { action: "enrol", confirmed: true, courseId: f.courseId, personIds, ...extra })) as EnrolOutcome;
  const lessons = () => lessonsForVersion(f.repo.read(), f.repo.read().versions[0].id).filter(isLearningLesson);
  const finish = async (e: string, id: string, ctx = ada) => {
    const l = f.repo.read().lessons.find((x) => x.id === id)!;
    for (const q of checkQuestions(l.content)) await recordMyProgress(ctx, e, id, { action: "answer", answerId: q.correctAnswerId });
    return (await recordMyProgress(ctx, e, id, { action: "complete", checkedItemIds: l.content.checklist?.items.map((i) => i.id) ?? [] })) as LearnerCompletion;
  };
  const live = async () => { f.approve(); await f.act("publish"); };
  beforeEach(async () => { f = await learningFixture(); });

  it("blocks publication with linked issues and keeps the content", async () => {
    const w = await f.workspace();
    const r = reviewWorkspace(w);
    assert.equal(f.repo.read().lessons.length, 94);
    assert.equal(r.questions.total, 132);
    assert.equal(r.reviews.length, 108);
    const failing = r.publication.checks.filter((c) => !c.ok).map((c) => c.id);
    assert.deepEqual(failing, ["photos", "reviews", "bank", "certificate"]);
    assert.ok(r.publication.checks.every((c) => c.issues.every((i) => i.href.startsWith(`/academy/courses/${f.courseId}`))));
    await assert.rejects(f.act("publish"), status(422));
    await assert.rejects(f.act("publish", { confirmed: false }), status(400));
    await assert.rejects(enrol(["driver-ada-cole"]), status(409));
    assert.equal((await academyOverview(f.ctx)).publication[0].blockers.length, 4);
  });

  it("detects incomplete lessons, modules and exam settings", async () => {
    f.approve();
    const s = f.repo.read();
    s.lessons[0].title = "";
    s.modules.push({ ...s.modules[0], id: "empty", title: "Empty", sortOrder: 99 });
    s.lessons.find((l) => l.content.assessment)!.content.assessment!.config.passMarkPercent = 500;
    f.repo.write(s);
    const failing = reviewWorkspace(await f.workspace()).publication.checks.filter((c) => !c.ok).map((c) => c.id);
    assert.deepEqual(failing, ["modules", "lessons", "exam"]);
  });

  it("refuses stale and concurrent publication", async () => {
    f.approve();
    await assert.rejects(f.act("publish", { token: "old" }), status(409));
    await assert.rejects(f.act("publish", { versionId: "other" }), status(409));
    const results = await Promise.allSettled([f.act("publish"), f.act("publish")]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(f.repo.read().audit.filter((a) => a.action === "course.publish").length, 1);
  });

  it("freezes versions and keeps enrolments on their version", async () => {
    await live();
    const v1 = f.repo.read().versions[0].id;
    const first = lessons()[0];
    const e = (await enrol(["driver-ada-cole"])).results[0].enrolmentId;
    await finish(e, first.id);
    assert.throws(() => updateLesson(first.id, { title: "Changed" }, "admin"));
    await assert.rejects(editWorkspace(f.ctx, f.courseId, { action: "approve-questions", ids: [], revision: (await f.workspace()).revision }), status(409));
    const d = await f.act("new-draft");
    assert.equal(d.lifecycle!.versionNumber, 2);
    await assert.rejects(f.act("new-draft"), status(409));
    await f.act("publish");
    await assert.rejects(enrol(["driver-ben-hart"], { versionId: v1 }), status(409));
    await enrol(["driver-ben-hart"]);
    const old = await f.workspace(v1);
    assert.deepEqual([old.canEdit, old.lifecycle!.versionStatus, old.lifecycle!.versions.map((v) => v.enrolments)], [false, "superseded", [1, 1]]);
    const mine = await getMyCourse(ada, e);
    assert.deepEqual([mine.versionNumber, mine.progress.completed], [1, 1]);
    await f.act("archive");
    await assert.rejects(enrol(["driver-cara-moss"]), status(409));
    await assert.rejects(f.act("new-draft"), status(409));
    await finish(e, lessons()[1].id);
    const actions = f.repo.read().audit.map((a) => a.action);
    for (const a of ["course.publish", "course.new_draft", "course.supersede", "course.archive", "enrolment.create", "enrolment.start"]) assert.ok(actions.includes(a), a);
  });

  it("enrols in bulk once and filters learners", async () => {
    await live();
    await assert.rejects(enrol(["driver-ada-cole"], { confirmed: undefined }), status(400));
    await assert.rejects(enrol(["driver-ada-cole", "driver-old"]), status(422));
    await assert.rejects(enrol(["nobody"]), status(404));
    assert.equal(f.repo.read().enrolments.length, 0);
    const out = await enrol(["driver-ada-cole", "driver-ada-cole", "learner-external-one"]);
    assert.equal(out.enrolled, 2);
    const again = await enrol(["driver-ada-cole", "driver-ben-hart"]);
    assert.deepEqual([again.enrolled, again.skipped], [1, 1]);
    await openMyLesson(ada, out.results[0].enrolmentId, lessons()[0].id);
    const { rows, counts } = await getLearning(f.ctx);
    assert.deepEqual(counts, { enrolled: 3, started: 1, progressing: 1, material: 0, exam: 0 });
    assert.deepEqual(learningCounts(rows, "other").enrolled, 0);
    assert.equal(filterLearners(rows, { filter: "not_started" }).length, 2);
    assert.equal(filterLearners(rows, { filter: "enrolled", kind: "learner" }).length, 1);
    assert.equal(filterLearners(rows, { search: "ada" }).length, 1);
  });

  it("validates, resumes and completes learning", async () => {
    await live();
    const e = (await enrol(["driver-ada-cole"])).results[0].enrolmentId;
    const all = lessons();
    await openMyLesson(ada, e, all[3].id);
    assert.equal((await getMyCourse({ ...ada }, e)).resumeLessonId, all[3].id);
    const check = all.find((l) => checkQuestions(l.content).length > 1)!;
    const [q] = checkQuestions(check.content);
    await assert.rejects(recordMyProgress(ada, e, check.id, { action: "complete" }), status(422));
    await assert.rejects(recordMyProgress(ada, e, check.id, { action: "answer", answerId: "x" }), status(422));
    assert.equal(((await recordMyProgress(ada, e, check.id, { action: "answer", answerId: q.answers.find((a) => a.id !== q.correctAnswerId)!.id })) as any).correct, false);
    await recordMyProgress(ada, e, check.id, { action: "answer", answerId: q.correctAnswerId });
    const opened = await openMyLesson(ada, e, check.id);
    assert.equal(opened.answered, 1);
    assert.ok(!JSON.stringify(opened).includes("correctAnswerId"));
    assert.ok((await finish(e, check.id)).progress.completed === 1);
    assert.ok((await finish(e, check.id)).duplicate);
    let modules = 0;
    for (const l of all) if ((await finish(e, l.id)).moduleCompleted) modules++;
    const c = await getMyCourse(ada, e);
    assert.equal(modules, c.modules.length);
    assert.deepEqual([c.progress.percent, c.examReady, c.resumeLessonId, c.status], [100, true, null, "active"]);
    const exam = f.repo.read().lessons.find((l) => l.template === "final_assessment")!;
    await assert.rejects(openMyLesson(ada, e, exam.id), status(409));
    assert.equal((await getLearning(f.ctx)).counts.exam, 1);
  });

  it("limits courses and media to the enrolled learner", async () => {
    await live();
    const e = (await enrol(["driver-ada-cole"])).results[0].enrolmentId;
    assert.equal((await listMyCourses(ben)).courses.length, 0);
    await assert.rejects(getMyCourse(ben, e), status(404));
    await assert.rejects(recordMyProgress(ben, e, lessons()[0].id, { action: "complete" }), status(404));
    await assertMyMedia(ada, e, f.mediaId);
    await assert.rejects(assertMyMedia(ben, e, f.mediaId), status(404));
    await assert.rejects(assertMyMedia(ada, e, "other"), status(404));
    await changeEnrolments(f.ctx, { action: "withdraw", confirmed: true, enrolmentId: e });
    await assert.rejects(assertMyMedia(ada, e, f.mediaId), status(404));
    const next = await enrol(["driver-ada-cole"], { action: "recertify" });
    const p = await getLearnerProfile(f.ctx, "driver-ada-cole");
    assert.deepEqual(p.enrolments.map((x) => [x.cycleNumber, x.current]), [[2, true], [1, false]]);
    assert.equal(p.enrolments[0].id, next.results[0].enrolmentId);
    assert.ok(p.enrolments[1].history.some((h) => h.label === "Enrolment withdrawn"));
  });

  it("maps database commands", async () => {
    const org = "00000000-0000-4000-8000-000000000001";
    const calls: any[] = [];
    const client = (r: object) => ({ rpc: async (fn: string, a: any) => { calls.push(a); return r; } }) as unknown as SupabaseClient;
    assert.equal(await hostedLifecycleReady(client({ error: { code: "PGRST202" } })), false);
    assert.equal(await hostedLifecycleCommand(org, "x", { p_organization_id: "spoof" }, client({ data: 7 })), 7);
    assert.equal(calls[1].p_organization_id, org);
    await assert.rejects(hostedLifecycleCommand(org, "x", {}, client({ error: { code: "PT409", message: "Changed" } })), status(409));
    const sql = readFileSync("docs/vantage-academy/proposed-sql/006-academy-publishing-learning.sql", "utf8");
    const used = [...readFileSync("lib/academy/services/lifecycle-store.ts", "utf8").matchAll(/"(academy_\w+)", \{([^}]*)/g)];
    assert.equal(used.length, 6);
    for (const [, fn, args] of used) {
      const def = sql.slice(sql.search(new RegExp(`function public\\.${fn}\\(`, "i"))).split(")")[0];
      for (const [arg] of args.matchAll(/p_\w+/g)) assert.ok(def.includes(arg), `${fn} ${arg}`);
    }
  });
});

describe("Academy reads above 1000 rows (simulated API)", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const org = id(1), ver = id(2), course = id(3), mod = id(4), lesson = id(5);
  const many = (n: number, row: (i: number) => object) => Array.from({ length: n }, (_, i) => ({ id: id(100 + i), organization_id: org, ...row(i) }));
  /** Mimics PostgREST with a row cap. */
  const api = (tables: Record<string, any[]>, cap: number) => ({
    from(t: string) {
      let rows = [...(tables[t] ?? [])];
      const q: any = {
        select: () => q,
        eq: (c: string, v: any) => ((rows = rows.filter((r) => r[c] === v)), q),
        is: (c: string, v: any) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
        in: (c: string, v: any[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
        gt: (c: string, v: any) => ((rows = rows.filter((r) => r[c] > v)), q),
        or: (f: string) => ((rows = rows.filter((r) => f.split(",").some((x) => { const [c, , v] = x.split("."); return r[c] === v; }))), q),
        order: (c: string) => ((rows = rows.sort((a, b) => (a[c] < b[c] ? -1 : 1))), q),
        limit: async (n: number) => ({ data: rows.slice(0, Math.min(n, cap)), error: null, count: rows.length }),
      };
      return q;
    },
  }) as unknown as SupabaseClient;
  const now = "2027-01-01T00:00:00Z";
  const tables = {
    academy_courses: [{ id: course, organization_id: org, status: "published", current_published_version_id: ver }],
    academy_course_versions: [{ id: ver, organization_id: org, course_id: course, status: "published", published_at: now, title: "T" }],
    academy_modules: [{ id: mod, organization_id: org, course_version_id: ver, title: "M" }],
    academy_lessons: [{ id: lesson, organization_id: org, course_version_id: ver, module_id: mod, template: "text", content: {} }],
    drivers: many(2500, (i) => ({ first_name: `D${i}`, status: "approved", auth_user_id: id(i) })),
    academy_enrolments: many(2500, (i) => ({ course_id: course, course_version_id: ver, driver_id: id(100 + i), status: "active", created_at: now })),
    academy_lesson_progress: many(2500, (i) => ({ enrolment_id: id(100 + i), lesson_id: lesson, status: "completed", updated_at: now })),
    academy_audit: many(2500, (i) => ({ object_id: id(100 + i), action: "enrolment.create", created_at: now })),
    academy_media_categories: many(1200, (i) => ({ name: `C${i}`, sort_order: i })),
  };

  for (const cap of [1000, 300]) it(`keeps every row with an API cap of ${cap}`, async () => {
    const s = await createSupabaseAcademyCommandRepository(api(tables, cap)).readSnapshot({ organizationId: org, actorUserId: null });
    assert.deepEqual([s.drivers!.length, s.enrolments.length, s.progress.length, s.audit.length], [2500, 2500, 2500, 2500]);
    const ix = indexLearning(s);
    assert.deepEqual(learningCounts(learnerRows(ix)), { enrolled: 2500, started: 2500, progressing: 0, material: 2500, exam: 0 });
    assert.equal(learnerProfile(ix, id(2599), null)!.enrolments[0].history.length, 1);
    const mine = await readHostedLearnerSnapshot(org, id(2599), api(tables, cap));
    assert.deepEqual([mine.enrolments.length, mine.progress.length, mine.lessons.length, mine.drivers!.length], [1, 1, 1, 0]);
    assert.equal((await createSupabaseMediaBackend(api(tables, cap)).listCategories(org)).length, 1200);
  });

  it("fails loudly when completeness is unknown", async () => {
    const q = (r: object): any => ({ order: () => q(r), gt: () => q(r), limit: async () => ({ error: null, ...r }) });
    await assert.rejects(readAll(() => q({ data: [{ id: "a" }], count: null })));
    await assert.rejects(readAll(() => q({ data: [], count: 5 })));
    await assert.rejects(readAll(() => q({ data: [{ id: "a" }], count: 5 })));
  });

  it("lists every lesson on request", async () => {
    await learningFixture();
    assert.equal(listLessons({ all: true }).lessons.length, 94);
  });
});

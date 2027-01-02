import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { academyOverview } from "./facade";
import { filterLearners, isLearningLesson, learningCounts } from "./learning";
import { checkQuestions } from "./programme/bank";
import { reviewWorkspace } from "./programme/workspace";
import { hostedLifecycleCommand, hostedLifecycleReady } from "./repository/supabase-commands";
import { lessonsForVersion } from "./services/helpers";
import { assertMyMedia, changeEnrolments, getLearnerProfile, getLearning, getMyCourse, listMyCourses, openMyLesson, recordMyProgress, type EnrolOutcome, type LearnerCompletion } from "./services/learning";
import { updateLesson } from "./services/lessons";
import { editWorkspace } from "./services/programme";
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

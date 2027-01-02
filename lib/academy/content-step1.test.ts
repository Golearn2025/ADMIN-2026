import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FOUNDATION_PACKAGE_ID, foundationPackage } from "./content/foundation";
import type { AcademyStoreSnapshot } from "./domain";
import { blankQuestion, draftFromLesson, draftToPayload } from "./lesson-draft";
import { assessmentForVersion, bankLesson, checkQuestions, collapseQuestions, expandQuestions } from "./programme/bank";
import * as cert from "./programme/certificates";
import { applyImport, parsePackage, planImport } from "./programme/import";
import { allLessons, assessmentLesson, certificateLesson } from "./programme/workspace";
import { buildDraftChanges, changedDraft } from "./repository/draft-changes";
import { applyHostedImport, findHostedImport, hostedContentReady, saveHostedDraft } from "./repository/supabase-commands";
import { addLesson, duplicateLesson, getCourseBuilder, removeDraftLesson, updateCourse, updateModule } from "./services/courses";
import { getLessonBuilder, updateLesson } from "./services/lessons";
import { confirmImport, editWorkspace, getWorkspace, previewImport } from "./services/programme";
import { assertRevision } from "./services/revision";
import { foundationFixture } from "./testing/foundation-fixture";

const pkg = foundationPackage();
const all = pkg.modules.flatMap((m) => m.lessons);
const examId = all.find((l) => l.template === "final_assessment")!.contentId;
const certId = all.find((l) => l.template === "certificate_presentation")!.contentId;
const src = { packageId: FOUNDATION_PACKAGE_ID };

describe("Academy step 1", () => {
  let f: ReturnType<typeof foundationFixture>;
  const plan = async (body: object = src) => (await previewImport(f.ctx, f.courseId, { ...body })).plan!;
  const run = async (extra: object = {}, body: object = src) => {
    const p = await plan(body);
    const add = p.modules.flatMap((m) => m.lessons).filter((l) => l.status === "new").map((l) => l.contentId);
    return confirmImport(f.ctx, f.courseId, { ...body, token: p.token, add, confirmed: true, ...extra });
  };
  const edit = async (body: object) => editWorkspace(f.ctx, f.courseId, { revision: (await getWorkspace(f.ctx, f.courseId, "course")).revision, ...body });
  const bank = () => bankLesson(f.repo.read().lessons, f.repo.read().versions[0].id)!.content.assessment!;
  const check = () => f.repo.read().lessons.find((l) => l.template === "knowledge_check")!;
  beforeEach(() => { f = foundationFixture(); });

  it("keeps one copy of each question across both editors", async () => {
    await run();
    const q = bank().questions[0];
    await edit({ action: "question", question: { ...q, text: "From the bank?" } });
    assert.equal(check().content.practice!.prompt, "From the bank?");
    await edit({ action: "approve-questions", ids: [q.id] });
    const view = getLessonBuilder(check().id);
    assert.ok(view.lesson.bankLinked);
    const payload = draftToPayload(draftFromLesson(view));
    const practice = { ...check().content.practice!, feedbackCorrectBody: "New reason.", feedbackCorrectTitle: "Spot on" };
    updateLesson(view.lesson.id, { ...payload, practice, expectedRevision: view.lesson.revision }, "admin");
    const saved = bank().questions[0];
    assert.deepEqual([saved.explanation, saved.version, saved.status, saved.display], ["New reason.", 3, "draft", { feedbackCorrectTitle: "Spot on" }]);
    assert.equal(check().content.practice!.feedbackReviewBody, "Look again at the lesson. New reason.");
  });

  it("adds, removes and protects linked questions", async () => {
    await run();
    const id = check().id;
    const extra = { ...blankQuestion("knowledge_check", "q-new"), prompt: "Extra?", answers: [{ id: "q-new-1", label: "Yes" }, { id: "q-new-2", label: "No" }] };
    updateLesson(id, { questions: [...check().content.questions!, extra] }, "admin");
    assert.equal(bank().questions.find((q) => q.id === "q-new")!.practice, true);
    await edit({ action: "delete-question", id: "q-new" });
    assert.equal(checkQuestions(check().content).length, 5);
    const first = check().content.practice!.id;
    await edit({ action: "question", question: { ...bank().questions.find((q) => q.id === first)!, practice: false } });
    assert.equal(checkQuestions(check().content).length, 4);
    const a = addLesson(f.courseId, "mod-1", { template: "knowledge_check", title: "Hand made" }, "admin");
    const b = addLesson(f.courseId, "mod-1", { template: "knowledge_check", title: "Hand made 2" }, "admin");
    const copy = duplicateLesson(f.courseId, id, "admin");
    const ids = f.repo.read().lessons.filter((l) => l.template === "knowledge_check").flatMap((l) => checkQuestions(l.content).map((p) => p.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(copy.lessonId && b.lessonId);
    const only = getLessonBuilder(a.lessonId).lesson.content.practice!.id;
    await assert.rejects(edit({ action: "delete-question", id: only }), /at least one/);
    removeDraftLesson(f.courseId, bankLesson(f.repo.read().lessons, f.repo.read().versions[0].id)!.id, "admin");
    assert.equal(checkQuestions(check().content).length, 4);
  });

  it("links checks imported before the exam", async () => {
    await run({ add: all.filter((l) => l.contentId !== examId).map((l) => l.contentId) });
    assert.ok(collapseQuestions(f.repo.read().lessons).every((l) => !l.content.questionRefs));
    await run();
    assert.equal(collapseQuestions(f.repo.read().lessons).filter((l) => l.content.questionRefs).length, 11);
    assert.equal(bank().questions.length, 132);
  });

  it("never resets the bank, rules or certificate on replacement", async () => {
    await run();
    const q = bank().questions[10];
    await edit({ action: "question", question: { ...q, text: "Mine?", status: "approved" } });
    await edit({ action: "config", config: { ...bank().config, timeLimitMinutes: 50 } });
    const w = await getWorkspace(f.ctx, f.courseId);
    const exam = assessmentLesson(w)!;
    await edit({ action: "intro", lessonId: exam.id, statement: "My intro", body: "Body" });
    await edit({ action: "certificate", certificate: { ...certificateLesson(w)!.content.certificate!, programmeVersion: "1.1", approved: true } });
    const next = foundationPackage();
    const incoming = next.modules[11].lessons;
    incoming[0].content.assessment!.questions = [{ ...q, id: "NEW-Q" }];
    incoming[1].content.statement = "Updated";
    await run({ replace: [examId, certId] }, { content: next });
    const after = await getWorkspace(f.ctx, f.courseId);
    assert.equal(assessmentLesson(after)!.content.statement, incoming[0].content.statement);
    assert.equal(bank().questions.length, 133);
    assert.equal(bank().questions[10].text, "Mine?");
    assert.equal(bank().config.timeLimitMinutes, 50);
    assert.equal(assessmentLesson(after)!.minutes, 50);
    assert.deepEqual([certificateLesson(after)!.content.certificate!.programmeVersion, certificateLesson(after)!.content.certificate!.approved], ["1.1", true]);
  });

  it("keeps confirmed review decisions on replacement", async () => {
    await run();
    const l = f.repo.read().lessons.find((x) => x.content.meta?.review?.length)!;
    await edit({ action: "review", lessonId: l.id, reviewId: l.content.meta!.review![0].id, confirmed: true, resolution: "OK" });
    updateLesson(l.id, { title: "Changed" }, "admin");
    await run({ replace: [l.content.meta!.contentId] });
    assert.equal(f.repo.read().lessons.find((x) => x.id === l.id)!.content.meta!.review![0].resolution, "OK");
  });

  it("binds each bank to its own course version", async () => {
    await run();
    const s = f.repo.read();
    const v1 = s.versions[0];
    assert.equal(assessmentForVersion(s, v1.id, { published: true }), null);
    Object.assign(v1, { status: "published", publishedAt: "2027-01-01" });
    s.versions.push({ ...v1, id: "v2", status: "draft", publishedAt: null });
    const copies = structuredClone(s.lessons).map((l) => ({ ...l, id: `${l.id}-2`, courseVersionId: "v2" }));
    bankLesson(copies, "v2")!.content.assessment!.questions[0].text = "Version two?";
    const out = expandQuestions(collapseQuestions([...s.lessons, ...copies]));
    const first = (v: string) => out.find((l) => l.courseVersionId === v && l.template === "knowledge_check")!.content.practice!.prompt;
    assert.notEqual(first(v1.id), "Version two?");
    assert.equal(first("v2"), "Version two?");
    assert.throws(() => expandQuestions(collapseQuestions(copies).filter((l) => l.template !== "final_assessment").concat(s.lessons)), /missing/);
  });

  it("rejects stale Studio edits", async () => {
    await run();
    const l = f.repo.read().lessons[1];
    const rev = getLessonBuilder(l.id).lesson.revision;
    const next = updateLesson(l.id, { title: "First", expectedRevision: rev }, "admin");
    assert.throws(() => updateLesson(l.id, { title: "Second", expectedRevision: rev }, "admin"), /another window/);
    updateLesson(l.id, { title: "Third", expectedRevision: next.lesson.revision }, "admin");
    const c = getCourseBuilder(f.courseId);
    updateCourse(f.courseId, { title: "Renamed course", expectedRevision: c.course.revision }, "admin");
    assert.throws(() => updateCourse(f.courseId, { title: "Late course", expectedRevision: c.course.revision }, "admin"), /another window/);
    updateModule(f.courseId, "mod-1", { title: "One", expectedRevision: c.modules[0].revision }, "admin");
    assert.throws(() => updateModule(f.courseId, "mod-1", { title: "Two", expectedRevision: c.modules[0].revision }, "admin"), /another window/);
    assert.throws(() => assertRevision(undefined, "x", true), /out of date/);
  });
});

describe("Hosted draft commands", () => {
  const ctx = { organizationId: "11111111-1111-4111-8111-111111111111", actorUserId: "22222222-2222-4222-8222-222222222222" };
  const fake = (reply: { data?: unknown; error?: { code: string; message: string } | null }) => {
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const filters: unknown[][] = [];
    const chain = { select: () => chain, eq: (...a: unknown[]) => (filters.push(a), chain), maybeSingle: async () => ({ data: reply.data ?? null, error: reply.error ?? null }) };
    const client = { rpc: async (name: string, args: Record<string, unknown>) => (calls.push({ name, args }), { data: reply.data ?? null, error: reply.error ?? null }), from: () => chain };
    return { client: client as unknown as SupabaseClient, calls, filters };
  };
  const imported = () => {
    const before = foundationFixture().repo.read();
    const after = structuredClone(before) as AcademyStoreSnapshot;
    const target = { snapshot: after, course: after.courses[0], version: after.versions[0] };
    const parsed = parsePackage(foundationPackage()).pkg!;
    applyImport(parsed, target, planImport(parsed, target), { add: all.map((l) => l.contentId), replace: [] }, "admin", "2027-01-01");
    return { before, after, versionId: target.version.id };
  };

  it("builds one complete import payload", () => {
    const { before, after, versionId } = imported();
    const c = buildDraftChanges(before, after, versionId, { imported: new Map() });
    assert.equal(c.lessons.length, 94);
    assert.ok(c.expected.exact && c.expected.modules.length === 12 && c.expected.version_updated_at);
    assert.deepEqual(c.modules.map((m) => m.op), ["update"]);
    for (const l of c.lessons as Array<Record<string, any>>) {
      assert.ok(l.content.meta.contentId && !("storedTemplate" in l.content));
      assert.equal(l.template === "final_assessment", "assessment" in l.content);
      assert.equal(l.template === "certificate_presentation", "certificate" in l.content);
      if (l.template === "image") assert.ok(l.media_id || l.content.meta.temporaryPhoto.asset);
      if (l.template === "knowledge_check") assert.ok(l.content.questionRefs && l.content.practice === null);
      assert.ok(l.media_id || l.media_focal_x === null);
    }
  });

  it("sends only the operations migration 005 accepts", () => {
    const sql = readFileSync("docs/vantage-academy/proposed-sql/005-academy-content-import.sql", "utf8");
    const accepted = (kind: string) => [...sql.match(new RegExp(`\\(${kind}p_import and v_op not in \\(([^)]*)\\)`))![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    const { before: empty, after: before, versionId } = imported();
    const after = structuredClone(before);
    for (const l of after.lessons.slice(0, 3)) l.title = "Edited";
    const outcomes = new Map<string, "replaced" | "linked">([[after.lessons[0].id, "replaced"], [after.lessons[1].id, "linked"]]);
    const ops = [...buildDraftChanges(empty, before, versionId, { imported: new Map() }).lessons, ...buildDraftChanges(before, after, versionId, { imported: outcomes }).lessons].map((l) => l.op);
    assert.deepEqual([...new Set(ops)].sort(), accepted("").sort());
    after.lessons.pop();
    const saved = [...buildDraftChanges(empty, before, versionId).lessons, ...buildDraftChanges(before, after, versionId).lessons].map((l) => l.op);
    assert.deepEqual([...new Set(saved)].sort(), accepted("not ").sort());
  });

  it("guards only what a Studio edit touches", () => {
    const { after: before, versionId } = imported();
    const after = structuredClone(before);
    after.lessons[1].title = "Edited";
    assert.equal(changedDraft(before, after), versionId);
    const c = buildDraftChanges(before, after, versionId);
    assert.deepEqual([c.expected.exact, c.expected.lessons.length, c.lessons[0].op, c.version], [false, 1, "update", null]);
    after.versions[0].status = "published";
    assert.throws(() => changedDraft(before, after), /Publishing/);
  });

  it("calls the database functions with the session identity", async () => {
    const { before, after, versionId } = imported();
    const ok = fake({ data: { replayed: false, duration: 1, outcome: [] } });
    await applyHostedImport(ctx, { before, after, versionId, key: "import-key", fingerprint: "f".repeat(32), imported: new Map(), outcome: [] }, ok.client);
    assert.equal(ok.calls.length, 1);
    assert.deepEqual([ok.calls[0].name, ok.calls[0].args.p_organization_id, ok.calls[0].args.p_actor_user_id], ["academy_apply_import", ctx.organizationId, ctx.actorUserId]);
    await assert.rejects(saveHostedDraft({ ...ctx, actorUserId: null }, before, after, versionId, false, ok.client), /authorised/);
    await assert.rejects(saveHostedDraft(ctx, before, after, versionId, false, fake({ error: { code: "PT409", message: "x" } }).client), /another window/);
    const found = fake({ data: { request_fingerprint: "a", result: { duration: 5, outcome: [] } } });
    assert.equal((await findHostedImport(ctx, "k", "a", found.client))!.replayed, true);
    assert.deepEqual(found.filters[0], ["organization_id", ctx.organizationId]);
    await assert.rejects(findHostedImport(ctx, "k", "b", found.client), /already used/);
    assert.equal(await hostedContentReady(fake({ error: { code: "PGRST202", message: "missing" } }).client), false);
    assert.equal(await hostedContentReady(fake({ data: 1 }).client), true);
    await assert.rejects(hostedContentReady(fake({ error: { code: "XX000", message: "down" } }).client), /down/);
  });
});

describe("Migration 005 scope", () => {
  const read = (s = "") => readFileSync(`docs/vantage-academy/proposed-sql/005-academy-content-import${s}.sql`, "utf8").replace(/--.*$/gm, "");
  it("touches only Academy objects", () => {
    for (const sql of [read(), read("-rollback")]) {
      assert.ok(!/create table|security definer|storage\.|academy_attempts|academy_certificates|badge/i.test(sql));
      for (const [, name] of sql.matchAll(/(?:alter table|on|insert into|update|delete from)\s+public\.(\w+)/gi)) assert.match(name, /^academy_/);
      assert.ok(!/grant [^;]* to (anon|authenticated|public)/i.test(sql));
    }
    assert.ok(!/\b(insert into|update public|delete from|alter|drop|create)\b/i.test(read("-preflight")));
    assert.match(read("-tests"), /rollback;\s*$/);
  });
  it("matches the parameters sent by the server", () => {
    const sql = read();
    const ts = readFileSync("lib/academy/repository/supabase-commands.ts", "utf8");
    for (const fn of ["academy_save_draft", "academy_apply_import"]) {
      const params = sql.match(new RegExp(`function public\\.${fn}\\(([^)]*)\\)`))![1].match(/p_\w+/g)!;
      for (const p of params) assert.ok(ts.includes(`${p}:`), p);
    }
  });
  it("closes the old publishing route", () => {
    const route = readFileSync("app/api/admin/academy/courses/[courseId]/snapshot/route.ts", "utf8");
    assert.match(route, /410/);
    assert.ok(!route.includes("facade"));
  });
});

describe("Derived badges", () => {
  const settings = all.find((l) => l.content.certificate)!.content.certificate!;
  const c = (reference: string, completedAt: string, cycle = 1) => cert.buildCertificate(settings, { reference, learnerName: "T", completedAt, cycle, sample: false });
  const badges = (certificates: cert.IssuedCertificate[], now: string) => cert.earnedBadges({ lessonsCompleted: false, certificates, now });
  const a = c("A", "2027-01-01T00:00:00.000Z");
  const b = c("B", "2027-12-01T00:00:00.000Z", 2);

  it("handles expiry, gaps, replacement and revocation", () => {
    assert.deepEqual(badges([a, b], "2028-02-01T00:00:00.000Z"), ["academy-certified", "years-1"]);
    assert.deepEqual(badges([b, a], "2028-02-01T00:00:00.000Z"), badges([a, b], "2028-02-01T00:00:00.000Z"));
    assert.deepEqual(badges([a], "2028-01-01T00:00:00.000Z"), []);
    const late = c("C", "2028-03-01T00:00:00.000Z", 2);
    assert.deepEqual(badges([a, late], "2028-06-01T00:00:00.000Z"), ["academy-certified"]);
    let r = cert.registerCertificate({ certificates: [], audit: [] }, a);
    r = cert.registerCertificate(r, b);
    r = cert.replaceCertificate(r, "A", { reference: "A2", learnerName: "U" }, "Typo", "2027-02-01T00:00:00.000Z");
    assert.deepEqual(badges(r.certificates, "2028-02-01T00:00:00.000Z"), ["academy-certified", "years-1"]);
    r = cert.revokeCertificate(r, "A2", "Fraud", "2028-01-01T00:00:00.000Z");
    assert.deepEqual(badges(r.certificates, "2028-02-01T00:00:00.000Z"), ["academy-certified"]);
    const open = { ...a, expiresAt: null };
    const revoked = { ...b, status: "revoked" as const };
    assert.deepEqual(badges([open, revoked, late], "2028-06-01T00:00:00.000Z"), ["academy-certified"]);
    assert.deepEqual(badges([open, revoked], "2028-06-01T00:00:00.000Z"), []);
    assert.equal(cert.REVOCATION_RULE_STATUS, "OWNER DECISION PENDING");
    assert.deepEqual(r.certificates.map((x) => x.reference).sort(), ["A", "A2", "B"]);
  });
});

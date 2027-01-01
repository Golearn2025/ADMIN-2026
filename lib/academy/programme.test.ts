import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { evaluateLessonAnswer } from "./assessment";
import { FOUNDATION_PACKAGE_ID, foundationPackage } from "./content/foundation";
import { PREPARED_LESSONS } from "./content/prepared-lessons";
import { draftFromLesson, draftToPayload, draftToPlayerLesson, validateLessonDraft } from "./lesson-draft";
import { buildCertificatePdf } from "./programme/certificate-pdf";
import * as cert from "./programme/certificates";
import { AttemptLedger, examPool, requiredCorrect, scoreAttempt, seededRandom, selectQuestions, attemptView } from "./programme/exam";
import { lessonHash, parsePackage, planImport } from "./programme/import";
import { TEMPORARY_PHOTOS } from "./programme/photos";
import { decodeStoredLesson, encodeStoredLesson } from "./programme/storage";
import { DEFAULT_ASSESSMENT_CONFIG as CONFIG } from "./programme/validate";
import { allLessons, assessmentLesson, certificateLesson, reviewWorkspace } from "./programme/workspace";
import { rowsFromSnapshot, snapshotFromRows } from "./repository/mapping";
import { duplicateLesson } from "./services/courses";
import { getLessonBuilder, updateLesson } from "./services/lessons";
import { evaluatePreviewAnswer, getPreviewLesson } from "./services/preview";
import { confirmImport, editWorkspace, exportContent, getWorkspace, previewImport, simulateExam } from "./services/programme";
import { IMPLEMENTED_LESSON_TEMPLATES, isProgrammeTemplate } from "./templates";
import { foundationFixture } from "./testing/foundation-fixture";

const pkg = foundationPackage();
const lessons = pkg.modules.flatMap((m) => m.lessons);
const bank = lessons.find((l) => l.content.assessment)!.content.assessment!.questions;
const settings = lessons.find((l) => l.content.certificate)!.content.certificate!;

describe("Foundation curriculum", () => {
  it("has the full curriculum", () => {
    assert.equal(pkg.modules.length, 12);
    assert.deepEqual(pkg.modules.map((m) => m.lessons.length), [6, 8, 10, 12, 8, 8, 10, 7, 8, 7, 8, 2]);
    assert.equal(lessons.filter((l) => !isProgrammeTemplate(l.template)).length, 92);
    assert.equal(lessons.filter((l) => l.template === "final_assessment").length, 1);
    assert.equal(lessons.filter((l) => l.template === "certificate_presentation").length, 1);
    for (const t of IMPLEMENTED_LESSON_TEMPLATES) assert.ok(lessons.some((l) => l.template === t), t);
    assert.equal(new Set(lessons.map((l) => l.contentId)).size, 94);
    assert.deepEqual(parsePackage(pkg).errors, []);
  });

  it("preserves lesson 1.1 exactly", () => {
    const first = PREPARED_LESSONS["foundation-1-1"];
    const l = lessons[0];
    assert.deepEqual([l.title, l.template, l.minutes, l.mediaId, l.content.statement, l.content.body], [first.title, first.template, first.minutes, first.mediaId, first.statement, first.paragraphs.join("\n\n")]);
  });

  it("has complete, original, interactive content", () => {
    const seen = new Set<string>();
    for (const l of lessons) {
      const c = l.content;
      assert.ok(c.statement && c.body, l.contentId);
      assert.ok(!/lorem|ipsum|placeholder|TODO|TBC|\*\*/i.test(JSON.stringify({ ...c, meta: null })), l.contentId);
      for (const p of c.body!.split("\n\n")) {
        if (l.template === "knowledge_check") continue;
        assert.ok(!seen.has(p), p);
        seen.add(p);
      }
      if (l.template === "interactive_scenario" || l.template === "conversation_simulation") {
        const p = c.practice!;
        assert.ok(p.answers.length >= 3 && p.answers.length <= 4, l.contentId);
        for (const a of p.answers) if (a.id !== p.correctAnswerId) assert.ok(a.feedback && evaluateLessonAnswer(c, a.id).body === a.feedback);
      }
      if (l.template === "knowledge_check") assert.equal(1 + c.questions!.length, 5);
      if (l.template === "do_dont") assert.equal(c.comparison!.doItems.length, c.comparison!.dontItems.length);
      if (l.template === "image") assert.ok(c.meta?.temporaryPhoto);
    }
    for (const l of pkg.modules[8].lessons.slice(0, -1)) assert.ok(l.content.meta?.review?.some((r) => r.kind === "legal"), l.title);
    for (const a of TEMPORARY_PHOTOS) for (const src of [a.src, a.webp]) if (src) assert.ok(existsSync(`public${src}`), src);
  });

  it("includes the required scenarios and varied answers", () => {
    const text = (n: number) => JSON.stringify(pkg.modules[n - 1]);
    assert.match(text(1), /Mayfair/);
    assert.match(text(1), /phone call/);
    assert.match(text(6), /£500/);
    assert.match(text(6), /Executive Assistant[^]*personal number/);
    assert.match(text(6), /cash for it/);
    assert.match(text(6), /another driver/);
    for (const airport of ["Heathrow", "Gatwick", "London City", "Luton", "Stansted"]) assert.ok(text(7).includes(airport), airport);
    const choices = lessons.filter((l) => l.template !== "knowledge_check" && l.content.practice).map((l) => l.content.practice!);
    const used = new Set(choices.map((p) => p.answers.findIndex((a) => a.id === p.correctAnswerId)));
    assert.ok(used.size >= 3);
    const longest = bank.filter((q) => q.options.every((o) => o.id === q.correctOptionId || o.label.length < q.options.find((c) => c.id === q.correctOptionId)!.label.length));
    assert.ok(longest.length < bank.length * 0.4);
  });

  it("has a balanced question bank", () => {
    assert.ok(bank.length >= 120);
    assert.equal(new Set(bank.map((q) => q.moduleKey)).size, 11);
    assert.equal(new Set(bank.map((q) => q.text)).size, bank.length);
    const positions = [0, 0, 0, 0];
    for (const q of bank) positions[q.options.findIndex((o) => o.id === q.correctOptionId)]++;
    for (const n of positions) assert.ok(n > bank.length * 0.15 && n < bank.length * 0.35, String(positions));
    assert.ok(examPool(bank, "simulation").filter((q) => q.critical).length >= CONFIG.criticalCount);
  });
});

describe("Content import", () => {
  let f: ReturnType<typeof foundationFixture>;
  const src = { packageId: FOUNDATION_PACKAGE_ID };
  const plan = async (body: object = src) => (await previewImport(f.ctx, f.courseId, { ...body })).plan!;
  const rows = async (body: object = src) => (await plan(body)).modules.flatMap((m) => m.lessons);
  const run = async (extra: object = {}, body: object = src) => {
    const p = await plan(body);
    const add = p.modules.flatMap((m) => m.lessons).filter((l) => l.status === "new").map((l) => l.contentId);
    return confirmImport(f.ctx, f.courseId, { ...body, token: p.token, add, confirmed: true, ...extra });
  };
  beforeEach(() => { f = foundationFixture(); });

  it("previews without writing and requires confirmation", async () => {
    const before = f.repo.read();
    const w = await getWorkspace(f.ctx, f.courseId);
    assert.equal(w.source, "package");
    assert.equal(reviewWorkspace(w).lessons, 92);
    await plan();
    await assert.rejects(run({ confirmed: false }));
    assert.deepEqual(f.repo.read(), before);
  });

  it("imports into existing modules once and recalculates duration", async () => {
    const result = await run();
    assert.equal(result.outcomes.filter((o) => o.outcome === "added").length, 94);
    const s = f.repo.read();
    assert.equal(s.modules.length, 12);
    assert.equal(s.versions[0].estimatedDurationMinutes, lessons.reduce((n, l) => n + l.minutes, 0));
    assert.equal(s.versions[0].status, "draft");
    assert.equal(s.modules[0].summary, "Original");
    assert.ok(!s.modules[11].summary.includes("not implemented"));
    assert.equal(s.lessons[0].mediaId, f.mediaId);
    assert.ok((await rows()).every((l) => l.status === "identical"));
    await run();
    assert.equal(f.repo.read().lessons.length, 94);
  });

  it("rejects concurrent and stale submissions", async () => {
    const p = await plan();
    const body = { ...src, token: p.token, add: [lessons[1].contentId], confirmed: true };
    const results = await Promise.allSettled([confirmImport(f.ctx, f.courseId, body), confirmImport(f.ctx, f.courseId, body)]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    await assert.rejects(confirmImport(f.ctx, f.courseId, body), /changed/);
    assert.equal(f.repo.read().lessons.length, 1);
    await run();
    assert.equal(f.repo.read().lessons.length, 94);
  });

  it("recognises a hand-saved lesson 1.1", async () => {
    await run({ add: [lessons[0].contentId] });
    const s = f.repo.read();
    delete s.lessons[0].content.meta;
    f.repo.write(s);
    const row = (await rows())[0];
    assert.deepEqual([row.status, row.matchedBy], ["identical", "title"]);
    await run();
    assert.equal(f.repo.read().lessons.length, 94);
    assert.equal(f.repo.read().lessons[0].content.meta?.contentId, lessons[0].contentId);
  });

  it("keeps manual edits unless replacement is explicit", async () => {
    await run();
    const target = f.repo.read().lessons[2];
    const view = getLessonBuilder(target.id);
    const draft = draftFromLesson(view);
    assert.deepEqual(validateLessonDraft(draft), []);
    assert.ok(draftToPlayerLesson(draft, { id: "x", courseId: "c", courseTitle: "c", moduleTitle: "m", number: 1, totalLessons: 1 }).media?.src);
    updateLesson(target.id, { ...draftToPayload(draft), title: "Renamed", meta: { contentId: "hijack" } }, "admin");
    const edited = f.repo.read().lessons[2];
    assert.equal(edited.content.meta?.contentId, lessons[2].contentId);
    assert.ok(edited.content.meta?.temporaryPhoto);
    const row = (await rows())[2];
    assert.equal(row.status, "edited");
    assert.deepEqual(row.differences.map((d) => d.field), ["Title"]);
    await run();
    assert.equal(f.repo.read().lessons[2].title, "Renamed");
    await run({ replace: [row.contentId] });
    assert.equal(f.repo.read().lessons[2].title, lessons[2].title);
  });

  it("round-trips every lesson through the editor unchanged", async () => {
    await run();
    for (const l of f.repo.read().lessons.filter((x) => !isProgrammeTemplate(x.template))) {
      updateLesson(l.id, draftToPayload(draftFromLesson(getLessonBuilder(l.id))), "admin");
      const after = f.repo.read().lessons.find((x) => x.id === l.id)!;
      assert.equal(lessonHash(after), lessonHash(l), l.title);
    }
  });

  it("exports and re-imports, and accepts single lessons and modules", async () => {
    await run();
    const exported = await exportContent(f.ctx, f.courseId, {});
    assert.ok((await rows({ content: exported })).every((l) => l.status === "identical"));
    const one = { contentId: "custom-1", title: "Custom", template: "text", minutes: 2, content: { body: "Hello" } };
    assert.equal((await rows({ content: one, targetModuleId: "mod-3" }))[0].status, "new");
    await run({}, { targetModuleId: "mod-3", content: [one, { ...one, contentId: "custom-2" }] });
    await run({}, { content: { title: "New module", lessons: [{ ...one, contentId: "custom-3" }] } });
    const s = f.repo.read();
    assert.equal(s.lessons.filter((l) => l.moduleId === "mod-3").length, 12);
    assert.equal(s.modules.length, 13);
  });

  it("reports invalid content", () => {
    assert.ok(parsePackage({ hello: 1 }).errors.length);
    const bad = parsePackage([{ contentId: "a1", title: "X1", template: "knowledge_check", minutes: 0, content: {} }, { contentId: "a2", title: "X2", template: "interactive_scenario", minutes: 2, content: {} }]);
    assert.equal(bad.errors.length, 2);
    assert.ok(parsePackage([lessons[1], lessons[1]]).errors.length);
  });

  it("never changes published versions", async () => {
    const s = f.repo.read();
    s.versions[0].status = "published";
    f.repo.write(s);
    assert.equal(planImport(pkg, { snapshot: s, course: s.courses[0], version: s.versions[0] }).canImport, false);
    await assert.rejects(run(), /Published/);
  });

  it("fits the applied database constraints", async () => {
    await run();
    const s = f.repo.read();
    for (const l of s.lessons) {
      const stored = encodeStoredLesson(l);
      assert.ok((IMPLEMENTED_LESSON_TEMPLATES as string[]).includes(stored.template));
      assert.ok(stored.template !== "image" || l.mediaId);
      assert.deepEqual(decodeStoredLesson(stored.template, stored.content), { template: l.template, content: l.content });
    }
    const back = snapshotFromRows({ media: [], courses: [], versions: [], modules: [], enrolments: [], progress: [], audit: [], lessons: rowsFromSnapshot(s).academy_lessons } as never);
    assert.deepEqual(back.lessons.map((l) => l.template), s.lessons.map((l) => l.template));
    assert.equal(encodeStoredLesson({ ...s.lessons[2], mediaId: "m" }).template, "image");
  });

  it("supports owner edits and keeps answer keys from learners", async () => {
    await run();
    let w = await getWorkspace(f.ctx, f.courseId);
    const edit = async (body: object) => (w = await editWorkspace(f.ctx, f.courseId, { revision: w.revision, ...body }));
    const stale = w.revision;
    const img = allLessons(w)[2];
    await edit({ action: "photo", lessonId: img.id, mediaId: f.mediaId, objectPosition: "20% 30%", suggestion: "New" });
    assert.equal(allLessons(w)[2].media?.objectPosition, "20% 30%");
    await assert.rejects(editWorkspace(f.ctx, f.courseId, { revision: stale, action: "config", config: CONFIG }), /another window/);
    const r = reviewWorkspace(w).reviews[0];
    await edit({ action: "review", lessonId: r.lesson.id, reviewId: r.id, confirmed: true, resolution: "OK" });
    assert.equal(reviewWorkspace(w).reviews[0].status, "confirmed");
    await edit({ action: "question", question: { ...bank[0], text: "Changed?" } });
    assert.equal(assessmentLesson(w)!.content.assessment!.questions[0].version, 2);
    await edit({ action: "approve-questions", ids: bank.map((q) => q.id) });
    assert.deepEqual(reviewWorkspace(w).assessmentProblems, []);
    await edit({ action: "config", config: { ...CONFIG, timeLimitMinutes: 50 } });
    await edit({ action: "certificate", certificate: { ...settings, approved: true } });
    assert.ok(certificateLesson(w)!.content.certificate!.approved);
    const exam = assessmentLesson(w)!;
    assert.ok(!JSON.stringify(getPreviewLesson(f.courseId, exam.id)).includes("correctOptionId"));
    assert.throws(() => updateLesson(exam.id, { title: "Hack" }, "admin"));
    assert.throws(() => duplicateLesson(f.courseId, exam.id, "admin"));
    const kc = allLessons(w)[5];
    assert.equal(getPreviewLesson(f.courseId, kc.id).questions!.length, 4);
    assert.ok(evaluatePreviewAnswer(f.courseId, kc.id, kc.content.questions![2].correctAnswerId).correct);
    const copy = duplicateLesson(f.courseId, allLessons(w)[1].id, "admin");
    assert.equal(getLessonBuilder(copy.lessonId).lesson.contentId, undefined);
  });

  it("isolates simulations", async () => {
    const before = f.repo.read();
    const call = (body: object) => simulateExam(f.ctx, f.courseId, { session: "session-1", source: "package", ...body }) as Promise<any>;
    const { attempt } = await call({ action: "start" });
    assert.ok(!/correctOptionId|explanation|critical/.test(JSON.stringify(attempt)));
    assert.equal((await call({ action: "start" })).attempt.id, attempt.id);
    await call({ action: "answer", attemptId: attempt.id, questionId: attempt.questions[0].id, optionId: attempt.questions[0].options[0].id, flagged: true });
    const done = await call({ action: "submit", attemptId: attempt.id });
    assert.equal(done.result.mode, "simulation");
    assert.deepEqual((await call({ action: "submit", attemptId: attempt.id })).result, done.result);
    assert.equal((await call({ action: "pass" })).result.passed, true);
    assert.equal((await call({ action: "fail" })).result.passed, false);
    assert.deepEqual(f.repo.read(), before);
  });
});

describe("Assessment engine", () => {
  const approved = bank.map((q) => ({ ...q, status: "approved" as const }));
  const fill = (ledger: AttemptLedger, correct: number) => {
    const a = ledger.active(0)!;
    [...a.questions].sort((x, y) => Number(y.critical) - Number(x.critical)).forEach((q, i) => {
      a.answers[q.id] = i < correct ? q.correctOptionId : q.options.find((o) => o.id !== q.correctOptionId)!.id;
    });
    return a;
  };
  const start = () => {
    const l = new AttemptLedger("official", "e1");
    l.start("a1", approved, CONFIG, 0, 7);
    return l;
  };

  it("scores 35, 36 and 40", () => {
    assert.equal(requiredCorrect(CONFIG), 36);
    for (const [n, pass] of [[35, false], [36, true], [40, true]] as const) {
      const l = start();
      fill(l, n);
      const r = l.submit("a1", 1000);
      assert.deepEqual([r.correct, r.passed], [n, pass]);
    }
  });

  it("fails on a critical mistake", () => {
    const a = fill(start(), 40);
    const q = a.questions.find((x) => x.critical)!;
    a.answers[q.id] = q.options.find((o) => o.id !== q.correctOptionId)!.id;
    const r = scoreAttempt(a, 1);
    assert.deepEqual([r.correct, r.passed, r.criticalFailed], [39, false, 1]);
    assert.equal(r.recommendations[0].moduleKey, q.moduleKey);
  });

  it("balances and randomises", () => {
    const a = selectQuestions(bank, CONFIG, "simulation", seededRandom(1));
    const counts = new Map<string, number>();
    a.forEach((q) => counts.set(q.moduleKey, (counts.get(q.moduleKey) ?? 0) + 1));
    assert.equal(counts.size, 11);
    assert.ok(Math.max(...counts.values()) - Math.min(...counts.values()) <= 1);
    assert.equal(a.filter((q) => q.critical).length >= 4, true);
    assert.notDeepEqual(a.map((q) => q.id), selectQuestions(bank, CONFIG, "simulation", seededRandom(2)).map((q) => q.id));
    assert.throws(() => selectQuestions(bank, CONFIG, "official", seededRandom(1)));
  });

  it("handles duplicates, interruption, expiry and retries", () => {
    const l = start();
    const a = l.active(0)!;
    l.answer("a1", a.questions[0].id, a.questions[0].options[0].id, true, 10);
    const resumed = l.start("a2", approved, CONFIG, 20, 9);
    assert.equal(resumed.id, "a1");
    assert.deepEqual(attemptView(resumed, 20).flagged, [a.questions[0].id]);
    const first = l.submit("a1", 30);
    assert.equal(l.submit("a1", 40), first);
    assert.throws(() => l.answer("a1", a.questions[0].id, a.questions[0].options[1].id, null, 50));
    assert.throws(() => l.start("a2", approved, CONFIG, 60, 9), /retry/);
    const later = 25 * 3_600_000;
    const b = l.start("a2", approved, CONFIG, later, 9);
    assert.throws(() => l.answer("a2", b.questions[0].id, b.questions[0].options[0].id, null, b.expiresAt + 1));
    assert.equal(l.submit("a2", b.expiresAt + 5).expired, true);
    assert.throws(() => l.simulate("a2", "pass", later));
  });
});

describe("Certificates, renewal and badges", () => {
  const t0 = "2027-01-15T10:00:00.000Z";
  const real = (reference: string, completedAt: string, cycle = 1) => cert.buildCertificate(settings, { reference, learnerName: "Test", completedAt, cycle, sample: false });

  it("generates a one-page sample PDF", async () => {
    const pdf = await buildCertificatePdf(cert.sampleCertificate(settings, t0, "Ștefan Țăranu-Łukasiewicz ".repeat(3)));
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.equal(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length, 1);
  });

  it("keeps history through replacement and revocation", () => {
    let r = cert.registerCertificate({ certificates: [], audit: [] }, real("A", t0));
    assert.throws(() => cert.registerCertificate(r, real("B", t0)));
    assert.throws(() => cert.revokeCertificate(r, "A", " ", t0));
    r = cert.replaceCertificate(r, "A", { reference: "B", learnerName: "Fixed" }, "Typo", t0);
    assert.equal(r.certificates[1].expiresAt, r.certificates[0].expiresAt);
    r = cert.revokeCertificate(r, "B", "Error", t0);
    assert.deepEqual(r.certificates.map((c) => cert.certificateState(c, t0)), ["replaced", "revoked"]);
    assert.equal(r.audit.length, 3);
  });

  it("schedules renewal and awards only verified badges", () => {
    const c = real("A", t0);
    assert.equal(c.expiresAt, "2028-01-15T10:00:00.000Z");
    assert.equal(cert.addMonths("2028-02-29T00:00:00.000Z", 12), "2029-02-28T00:00:00.000Z");
    assert.deepEqual(cert.reminderSchedule(c.expiresAt!).map((x) => x.days), [60, 30, 7]);
    const cycles: cert.Cycle[] = [{ number: 1, status: "completed", startedAt: t0, completedAt: t0, mode: "initial" }];
    assert.throws(() => cert.startRenewalCycle(cycles, c, t0));
    const next = cert.startRenewalCycle(cycles, c, "2027-12-01T00:00:00.000Z");
    assert.deepEqual([next[0], next[1].number, next[1].mode], [cycles[0], 2, "full_retake"]);
    assert.deepEqual(cert.earnedBadges({ lessonsCompleted: false, certificates: [cert.sampleCertificate(settings, t0)], now: t0 }), []);
    const chain = [c, real("B", "2028-01-01T00:00:00.000Z", 2), real("C", "2028-12-20T00:00:00.000Z", 3)];
    assert.deepEqual(cert.earnedBadges({ lessonsCompleted: true, certificates: chain, now: "2029-02-01T00:00:00.000Z" }), ["foundation-completed", "academy-certified", "years-1", "years-2"]);
    assert.equal(cert.BADGES.length, 8);
  });
});

/** Browser harness for programme-ui.test.ts. Requests reach the real services over an in-memory store. */
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import CourseStudioPage from "../../../app/(admin)/academy/courses/[courseId]/page";
import { AcademyStudioChromeProvider } from "../../../components/academy/admin/AcademyStudioChrome";
import { ProgrammeWorkspace } from "../../../components/academy/programme/ProgrammeWorkspace";
import { allLessons, assessmentLesson, type Workspace, type WorkspaceLesson } from "../programme/workspace";
import "../../../components/academy/admin/academy-studio.css";
import "../../../components/academy/chauffeur/concept-c.css";
import "../../../components/academy/programme/programme.css";

const w = window as any;
w.confirm = () => true;
w.__nav = [];
const courseId: string = w.__course;
let downloads = 0;
HTMLAnchorElement.prototype.click = function () { if (this.download) downloads++; };

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
function ok(v: unknown, m: string) { if (!v) throw new Error(`${m} :: ${document.body.textContent!.slice(0, 300)}`); }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const text = () => document.body.textContent ?? "";
const screen = () => $(".academy-device-screen")?.textContent ?? "";
async function until<T>(f: () => T | null | undefined | false, m: string): Promise<T> {
  for (let i = 0; i < 250; i++) { const v = f(); if (v) return v; await tick(); }
  throw new Error(`Timed out: ${m} :: ${text().slice(0, 400)}`);
}
const see = (s: string) => until(() => text().includes(s), s);
const find = (label: string) => $$("button").find((b) => b.textContent?.trim() === label || b.getAttribute("aria-label") === label) as HTMLButtonElement | undefined;
async function click(target: string | Element) {
  const el = typeof target === "string" ? await until(() => { const b = find(target); return b && !b.disabled && b; }, `button ${target}`) : (target as HTMLElement);
  el.click();
  await tick();
}
async function type(target: string, value: string) {
  const el = await until(() => $<HTMLInputElement>(target), target);
  const select = el instanceof HTMLSelectElement;
  const proto = select ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(select ? "change" : "input", { bubbles: true }));
  await tick();
}
let root: Root;
async function mount(node: ReactNode, search = "") {
  root?.unmount();
  w.__search = search;
  root = createRoot($("#app")!);
  root.render(<div className="academy-studio"><AcademyStudioChromeProvider>{node}</AcademyStudioChromeProvider></div>);
  await tick(40);
}
const show = (section: string, extra: { go?: string; pkg?: string } = {}) => mount(<ProgrammeWorkspace courseId={courseId} section={section} {...extra} />);
const load = async (): Promise<Workspace> => (await fetch(`/api/admin/academy/courses/${courseId}/programme`)).json();
const unchanged = async () => ok(await (await fetch("/unchanged")).json(), "store changed");
const fits = () => { const s = $(".academy-device-screen")!; ok(s.scrollWidth <= s.clientWidth + 1, `overflow ${s.scrollWidth} > ${s.clientWidth}: ${screen().slice(0, 80)}`); };
const jump = (id: string) => type(".ap-jump", id);

async function finishLesson(l: WorkspaceLesson) {
  for (const c of $$(".academy-c-check-item input")) await click(c);
  const qs = l.content.practice ? [l.content.practice, ...(l.content.questions ?? [])] : [];
  for (const [i, q] of qs.entries()) {
    const pick = (id: string) => $$(".academy-c-answer")[q.answers.findIndex((a) => a.id === id)];
    if (i === 0) {
      await click(pick(q.answers.find((a) => a.id !== q.correctAnswerId)!.id));
      await click("Check answer");
      await click("Try again");
    }
    await click(pick(q.correctAnswerId));
    await click("Check answer");
    if (i < qs.length - 1) await click("Next question");
  }
  await click("Continue");
}

let pkg: Workspace;
const cases: Array<[string, () => Promise<void>]> = [
  ["review shows the package before import", async () => {
    pkg = await load();
    await show("review");
    await see("Publication blockers");
    ok(text().includes("Nothing here is saved") && $$(".ap-stat strong")[1].textContent === "92", "stats");
    await click(`Preview ${pkg.modules[0].lessons[0].title}`);
    ok(screen().includes(pkg.modules[0].lessons[0].title), "peek");
    for (const s of ["photos", "questions", "assessment", "certificate"]) {
      await show(s);
      await until(() => $(".ap-page .academy-studio-card"), s);
      ok(!find("Replace") && !find("Save rules") && !find("Save settings") && !find("New question"), `${s} read-only`);
    }
  }],
  ["learner preview walks a module and every lesson type", async () => {
    await show("learn");
    await see("My Academy");
    await click("Courses");
    ok($$(".vl-module").length === 12, "12 modules");
    await click("Home");
    await click("Start course");
    for (const l of pkg.modules[0].lessons) await finishLesson(l);
    await see("Module complete");
    await click("Continue learning");
    ok(screen().includes(pkg.modules[1].lessons[0].title), "continues");
    const seen = new Set<string>();
    for (const l of allLessons(pkg)) {
      await jump(l.id);
      ok($(".academy-device-screen h1")?.textContent === l.title, l.title);
      fits();
      if (!seen.has(l.template) && !l.content.assessment && !l.content.certificate) { seen.add(l.template); await finishLesson(l); }
    }
    ok(seen.size === 9, "nine types");
    await click("Exit");
    ok(screen().includes("of 92 lessons") && !screen().includes(" 0 of 92"), "progress");
  }],
  ["one device at a time on phone, tablet and desktop", async () => {
    await show("learn", { go: "certificate" });
    await see("unlocks when you pass");
    await click("Sample certificate");
    for (const d of ["Tablet", "Desktop", "Phone"]) {
      await click(`${d} preview`);
      ok($$(".academy-device").length === 1 && $(`.academy-device-${d.toLowerCase()}`), d);
      ok(screen().includes("SAMPLE — NOT VALID"), "sample");
      fits();
      const c = $(".vl-cert")!;
      ok(c.scrollHeight <= c.clientHeight + 2, `certificate clipped on ${d}: ${c.scrollHeight}/${c.clientHeight}`);
    }
    await click("Download sample PDF");
    await until(() => downloads === 1, "pdf");
  }],
  ["exam simulation, results and awards", async () => {
    await show("learn", { go: "exam" });
    await click("Start assessment");
    await see("Question 1 of 40");
    await click($(".academy-c-answer")!);
    await click("Flag for review");
    await click("Next");
    await see("Question 2 of 40");
    await click("Previous");
    ok($(".academy-c-answer[aria-pressed=true]"), "answer kept");
    await show("learn", { go: "exam" });
    await see("1 of 40 answered");
    await click("All questions");
    await see("39 unanswered · 1 flagged");
    await click("Submit assessment");
    await click("Yes, submit");
    await see("Not passed this time");
    await see("Recommended review");
    await click("Try again");
    await see("Question 1 of 40");
    await click("Simulate pass");
    await see("You passed");
    ok($$(".vl-history li").length === 2, "history");
    await click("View certificate");
    await see("SAMPLE — NOT VALID");
    await click("Complete all lessons");
    await click("Exit");
    await click("Awards");
    ok($$(".vl-badges [data-earned=true]").length === 2, "badges");
    await click("Reset");
    await see("0 of 92 lessons");
    await click("Simulate fail");
    await see("Not passed this time");
    await unchanged();
  }],
  ["import is paused before the migration", async () => {
    await fetch("/pending?on");
    await show("import");
    await see("is paused until");
    await click("Open package");
    await see("Import paused");
    ok(find("Import selected")!.disabled, "paused");
    await fetch("/pending");
    await unchanged();
  }],
  ["import with exclusion, confirmation and no duplicates", async () => {
    await show("import");
    await type("[aria-label='Paste JSON']", "{nope");
    await click("Check JSON");
    await see("not valid JSON");
    await type("[aria-label='Paste JSON']", "{}");
    await click("Check JSON");
    await see("cannot be imported");
    await click("Back");
    await click("Open package");
    await see("94 to add");
    await click($(".ap-import-row input")!);
    await see("93 to add");
    await click("Add missing only");
    await click("Import selected");
    await unchanged();
    await click("Confirm import");
    await see("Import complete");
    await show("import", { pkg: "vl-foundation" });
    await see("0 to add");
    ok(find("Import selected")!.disabled, "nothing to import");
  }],
  ["review points and photos are editable", async () => {
    await show("review");
    await see("Saved draft");
    const before = $$(".ap-review").length;
    await click("Mark as confirmed");
    await until(() => $$(".ap-review").length === before - 1, "confirmed");
    await show("photos");
    await type("[aria-label='Filter photographs']", "temporary");
    const n = $$(".ap-photo").length;
    await click("Replace");
    await click(await until(() => $(".academy-media-picker .academy-media-card"), "card"));
    await click("Use this photograph");
    await until(() => $$(".ap-photo").length === n - 1, "replaced");
  }],
  ["question bank editing and approval", async () => {
    await show("questions");
    await type("[aria-label='Filter by type']", "critical");
    await click("Edit");
    await type("#q-text", "An edited critical question?");
    await click("Save question");
    await see("An edited critical question?");
    await click("Approve");
    await see("Return to draft");
    const q = assessmentLesson(await load())!.content.assessment!.questions.find((x) => x.text === "An edited critical question?")!;
    ok(q.version === 2 && q.status === "approved", "saved");
  }],
  ["assessment rules", async () => {
    await show("assessment");
    await type("#questionCount", "20");
    await see("18 of 20");
    await click("Save rules");
    await until(() => $(".ap-saved"), "saved");
  }],
  ["certificate settings and lifecycle demo", async () => {
    await show("certificate");
    await type("#c-version", "1.1");
    await click("Save settings");
    await until(() => $(".ap-saved"), "saved");
    await type("#demo-reason", "Correction");
    await click("Replace certificate");
    await see("replaced");
    await type("#demo-reason", "Mistake");
    await click("Revoke certificate");
    await see("revoked");
  }],
  ["studio opens imported lessons and keeps programme data", async () => {
    const saved = await load();
    const kc = allLessons(saved).find((l) => l.content.questions?.length)!;
    await mount(<CourseStudioPage />, `lesson=${kc.id}`);
    await see("Add another question");
    ok($$("a").some((a) => a.textContent?.includes("Import Content")), "import link");
    await type("#lesson-title", "Renamed check");
    await click("Save Lesson");
    await tick(300);
    const after = allLessons(await load()).find((l) => l.id === kc.id)!;
    ok(after.title === "Renamed check" && after.content.questions?.length === kc.content.questions!.length && after.contentId === kc.contentId, "kept");
    const temp = allLessons(saved).find((l) => l.template === "image" && !l.mediaId)!;
    await mount(<CourseStudioPage />, `lesson=${temp.id}`);
    await see("Temporary image");
    await type("#lesson-title", "Renamed image");
    await click("Save Lesson");
    await tick(300);
    ok(allLessons(await load()).find((l) => l.id === temp.id)!.title === "Renamed image", "image saved");
  }],
  ["studio keeps edits after a conflict and shares bank questions", async () => {
    const kc = allLessons(await load()).find((l) => l.content.questions?.length)!;
    await mount(<CourseStudioPage />, `lesson=${kc.id}`);
    await see("shared with the course question bank");
    await type("#lesson-title", "Second save");
    await click("Save Lesson");
    await tick(300);
    await type("#lesson-title", "Third save");
    await click("Save Lesson");
    await tick(300);
    ok(allLessons(await load()).find((l) => l.id === kc.id)!.title === "Third save", "consecutive saves");
    await fetch(`/api/admin/academy/lessons/${kc.id}`, { method: "PATCH", body: JSON.stringify({ title: "Elsewhere", expectedRevision: (await (await fetch(`/api/admin/academy/lessons/${kc.id}`)).json()).lesson.revision }) });
    await type("#lesson-title", "Mine");
    await click("Save Lesson");
    await see("changed in another window");
    ok($<HTMLInputElement>("#lesson-title")!.value === "Mine", "edits kept");
    await show("questions");
    await type("[aria-label='Filter by type']", "practice");
    await click("Edit");
    await see("shared with its module knowledge check");
    await type("#q-text", "Shared question?");
    await click("Save question");
    await see("Shared question?");
    ok(allLessons(await load()).find((l) => l.id === kc.id)!.content.practice!.prompt === "Shared question?", "synced");
  }],
];

(async () => {
  const results = [];
  for (const [name, run] of cases) {
    try { await run(); results.push({ name }); } catch (err) { results.push({ name, error: String((err as Error).stack ?? err) }); }
  }
  navigator.sendBeacon("/done", JSON.stringify(results));
})();

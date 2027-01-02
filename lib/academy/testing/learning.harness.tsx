/** Browser harness for learning-ui.test.ts. Requests reach the real services over an in-memory store. */
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import Lessons from "../../../app/(admin)/academy/lessons/page";
import Overview from "../../../app/(admin)/academy/page";
import { AcademyLearnerProfile, AcademyLearners } from "../../../components/academy/admin/AcademyLearners";
import { AcademyStudioChromeProvider } from "../../../components/academy/admin/AcademyStudioChrome";
import { MyLearning } from "../../../components/academy/chauffeur/MyLearning";
import { ProgrammeWorkspace } from "../../../components/academy/programme/ProgrammeWorkspace";
import { allLessons, type Workspace } from "../programme/workspace";
import "../../../components/academy/admin/academy-studio.css";
import "../../../components/academy/chauffeur/concept-c.css";
import "../../../components/academy/programme/programme.css";

const w = window as any;
w.confirm = () => true;
w.__nav = [];
const courseId: string = w.__course;

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
function ok(v: unknown, m: string) { if (!v) throw new Error(`${m} :: ${document.body.textContent!.slice(0, 300)}`); }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const text = () => document.body.textContent ?? "";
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
const call = async (p: string) => (await fetch(p)).json();
const fits = () => ok(document.documentElement.scrollWidth <= window.innerWidth + 1, `overflow ${document.documentElement.scrollWidth}`);
const shot = async (name: string) => { window.scrollTo(0, 0); await tick(500); await fetch(`/shot?name=${name}`); };
w.__go = (u: string) => { w.__search = u.split("?")[1] ?? ""; root.render(<div className="academy-c"><MyLearning /></div>); };
const learn = async (search = "") => { root?.unmount(); root = createRoot($("#app")!); w.__go(`?${search}`); await tick(40); };
const stat = (label: string) => $$(".ap-stat").find((s) => s.querySelector("span")?.textContent === label)!;

const cases: Array<[string, () => Promise<void>]> = [
  ["blockers are shown and linked", async () => {
    await mount(<Overview />);
    await see("108 review points to confirm");
    ok($('a[href="/academy/learners?show=exam"]'), "stat link");
    fits();
    await show("review");
    await see("checks need attention");
    ok(find("Publish version 1")!.disabled, "publish disabled");
    await click($("#check-reviews summary")!);
    await shot("blockers");
    const link = $("#check-reviews a")!;
    await click(link);
    await until(() => document.getElementById(link.getAttribute("href")!.slice(1))?.dataset.target, "review focus");
    const href = $("#check-photos a")!.getAttribute("href")!;
    await show("photos", { go: new URLSearchParams(href.split("?")[1]).get("go")! });
    await see("Show all photographs"); ok($$(".ap-photo").length === 1, "one photo");
    fits();
  }],
  ["every lesson can be listed", async () => {
    await mount(<Lessons />);
    await click("Show more (50 of 94)");
    ok($$(".academy-list-row").length === 94, "all lessons");
  }],
  ["publish with confirmation", async () => {
    await call("/approve");
    await show("review");
    await click("Publish version 1");
    await click("Cancel");
    ok((await load()).canEdit, "cancel keeps draft");
    await click("Publish version 1");
    await click("Confirm publication");
    await see("This version is frozen.");
    fits();
  }],
  ["bulk enrolment", async () => {
    await mount(<AcademyLearners />);
    await click("Enrol learners");
    await type('[aria-label="Search people to enrol"]', "ada");
    await click($(".ap-pick input")!);
    await type('[aria-label="Search people to enrol"]', "");
    await click("Select all 5 shown");
    await click("Enrol 5 selected");
    await see("Enrol 5 learners on");
    fits();
    await click("Confirm enrolment");
    await see("5 enrolled.");
    await click("Enrol learners");
    await see("Already enrolled");
    ok($$(".ap-pick input:not(:disabled)").length === 0, "duplicates disabled");
    await click("Close");
  }],
  ["learner journey", async () => {
    const lessons = allLessons(await load());
    await learn();
    await click("Start course");
    await see(lessons[0].title);
    fits();
    for (const c of $$(".academy-c-check-item input")) await click(c);
    await click("Continue");
    await see(lessons[1].title);
    await learn();
    await see("1 of ");
    await click("Continue learning");
    await see(lessons[1].title);
    await click("Back");
    await see("Curriculum");
    fits();
    await shot("journey");
    const { course, lesson } = await call("/advance");
    await learn(`course=${course}&lesson=${lesson}`);
    const l = lessons.find((x) => x.id === lesson)!;
    await see(l.title);
    for (const c of $$(".academy-c-check-item input")) await click(c);
    const qs = [l.content.practice, ...(l.content.questions ?? [])].filter(Boolean);
    for (const [i, q] of qs.entries()) {
      await click($$(".academy-c-answer")[q!.answers.findIndex((a) => a.id === q!.correctAnswerId)]);
      await click("Check answer");
      if (i < qs.length - 1) await click("Next question");
    }
    await click("Continue");
    await see("Module complete");
    await learn("course=missing");
    await see("Course not found.");
  }],
  ["learner list and profile", async () => {
    await mount(<AcademyLearners />);
    await see("Ada Cole");
    ok(stat("Ready for exam").textContent!.startsWith("1"), "exam count");
    fits();
    await shot("learners");
    await click(stat("Ready for exam"));
    ok($$(".ap-person").length === 1, "filtered");
    await type('[aria-label="Search learners"]', "zzz");
    await see("No learners match");
    await mount(<AcademyLearnerProfile id="driver-ada-cole" />);
    await see("Enrolment history");
    await click($(".ap-module summary")!);
    fits();
    await shot("profile");
    await click("Withdraw enrolment");
    await click("Confirm withdrawal");
    await click("Start new cycle");
    await click("Confirm new cycle");
    await see("Earlier cycles (1)");
  }],
  ["new draft and history", async () => {
    const v1 = (await load()).lifecycle!.versionId;
    await show("review");
    await click("Create new draft");
    await click("Confirm new draft");
    await see("Draft · Version 2");
    await mount(<ProgrammeWorkspace courseId={courseId} section="review" version={v1} />);
    await see("Back to the current version");
    fits();
  }],
];
(async () => {
  const results = [];
  for (const [name, run] of cases) {
    try { await run(); results.push({ name }); } catch (err) { results.push({ name, error: String((err as Error).stack ?? err) }); }
  }
  navigator.sendBeacon("/done", JSON.stringify(results));
})();

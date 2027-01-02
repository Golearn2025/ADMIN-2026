/** Browser harness for spinner-ui.test.ts. The server holds writes so the pending state can be inspected. */
import { Suspense, use, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import CoursePage from "../../../app/(academy-local)/academy/learn/[courseId]/page";
import LessonPage from "../../../app/(academy-local)/academy/learn/[courseId]/lessons/[lessonId]/page";
import CourseStudioPage from "../../../app/(admin)/academy/courses/[courseId]/page";
import MediaPage from "../../../app/(admin)/academy/media/page";
import { AcademyMediaField } from "../../../components/academy/admin/AcademyMediaField";
import { AcademyStudioChromeProvider } from "../../../components/academy/admin/AcademyStudioChrome";
import { ProgrammeWorkspace } from "../../../components/academy/programme/ProgrammeWorkspace";
import { NO_MEDIA } from "../lesson-draft";
import { allLessons, type Workspace, type WorkspaceLesson } from "../programme/workspace";
import "../../../components/academy/admin/academy-studio.css";
import "../../../components/academy/chauffeur/concept-c.css";
import "../../../components/academy/programme/programme.css";

const w = window as any;
w.confirm = () => true;
w.__nav = [];
const courseId: string = w.__course;
let downloads = 0;
const anchorClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () { if (this.download) downloads++; else anchorClick.call(this); };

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

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const api = async (p: string) => (await fetch(p)).json();
const release = (fail = false) => api(`/release${fail ? "?fail" : ""}`);
const ready = (label: string) => until(() => { const b = find(label); return b && !b.disabled && b; }, `button ${label}`);
const settle = async () => { await document.fonts.ready; await tick(100); await document.fonts.ready; };
const box = (el: Element) => { const r = el.getBoundingClientRect(); return `${r.width}x${r.height}`; };

function spins(el: HTMLElement, before: string) {
  ok(el.getAttribute("aria-busy") === "true", `busy ${el.textContent}`);
  ok(box(el) === before, `size ${before} -> ${box(el)} for ${el.textContent}`);
  ok($$("[aria-busy=true]").length === 1, "one spinner");
  const ring = getComputedStyle(el, "::after");
  ok(ring.width === "17px" && ring.height === "17px" && ring.borderRadius === "50%", `ring ${ring.width}`);
  ok(ring.animationName === (reduced ? "academy-breathe" : "academy-spin"), ring.animationName);
  ok(getComputedStyle(el).webkitTextFillColor === "rgba(0, 0, 0, 0)", "label hidden");
  const gold = el.matches(".academy-primary-btn, .academy-gold-btn, .academy-c-primary");
  ok(ring.borderTopColor === (gold ? "rgb(255, 255, 255)" : "rgb(160, 122, 54)"), ring.borderTopColor);
}
async function press(label: string) {
  const el = await ready(label);
  await settle();
  const before = box(el);
  await api("/hold");
  el.click(); el.click();
  await tick(40);
  spins(el, before);
  ok(el.disabled, "disabled");
  el.click();
  await tick(60);
  ok((await api("/writes")) === 1, `one request for ${label}`);
  return el;
}
const idle = () => until(() => !$("[aria-busy=true]"), "spinner clears");
async function failThenSucceed(label: string, error = "Simulated failure") {
  await press(label);
  await release(true);
  await see(error);
  await idle();
  await press(label);
  await release();
  await idle();
}

// A router stub whose navigation stays pending, like a real Next.js transition.
let arrive: () => void = () => undefined;
function Gate({ wait }: { wait: Promise<void> | null }) { if (wait) use(wait); return null; }
function Router({ children }: { children: ReactNode }) {
  const [wait, setWait] = useState<Promise<void> | null>(null);
  w.__go = (u: string) => { w.__nav.push(u); setWait(new Promise<void>((r) => { arrive = r; })); };
  return <>{children}<Suspense><Gate wait={wait} /></Suspense></>;
}
async function navigates(el: HTMLElement) {
  await settle();
  const before = box(el);
  const n = w.__nav.length;
  el.click(); el.click();
  await tick(40);
  spins(el, before);
  ok(w.__nav.length === n + 1, "one navigation");
  arrive();
  await idle();
}

let lessons: WorkspaceLesson[];
let plain: WorkspaceLesson;
const cases: Array<[string, () => Promise<void>]> = [
  ["import", async () => {
    await show("import");
    await failThenSucceed("Open package");
    await click("Import selected");
    await failThenSucceed("Confirm import");
    await see("Import complete");
    lessons = allLessons(await load());
    plain = lessons.find((l) => !l.content.practice && !l.content.checklist && !l.content.assessment && !l.content.certificate)!;
  }],
  ["review decision", async () => {
    await show("review");
    await failThenSucceed("Mark as confirmed");
  }],
  ["certificate", async () => {
    await show("certificate");
    await failThenSucceed("Download sample PDF");
    await until(() => downloads === 1, "pdf");
    await failThenSucceed("Save settings");
  }],
  ["exam", async () => {
    await show("learn", { go: "exam" });
    await failThenSucceed("Start assessment");
    await see("Question 1 of");
    find("Next")!.click();
    await tick(0);
    ok(!$("[aria-busy=true]"), "next is synchronous");
    await click("All questions");
    await click("Submit assessment");
    await failThenSucceed("Yes, submit");
    await see("Not passed this time");
    await show("learn", { go: "certificate" });
    await click("Sample certificate");
    await failThenSucceed("Download sample PDF");
  }],
  ["lesson preview fades in and starts at the top", async () => {
    await show("learn", { go: plain.id });
    const player = await until(() => $(".academy-fade-in"), "player");
    const style = getComputedStyle(player);
    ok(reduced ? style.animationName === "none" : style.animationName === "academy-fade-in" && style.animationDuration === "0.2s", style.animationName);
    const s = $(".academy-device-screen")!;
    s.scrollTop = 300;
    ok(s.scrollTop > 0, "scrolled");
    (await ready("Continue")).click();
    await tick(40);
    ok(!$("[aria-busy=true]") && s.scrollTop === 0 && $(".academy-fade-in") !== player, "next lesson at top");
  }],
  ["learner route", async () => {
    const kc = lessons.find((l) => l.content.practice && !l.content.checklist)!;
    w.__lesson = kc.id;
    await mount(<Router><LessonPage /></Router>);
    const q = kc.content.practice!;
    await until(() => $(".academy-c-answer"), "answers");
    await click($$(".academy-c-answer")[q.answers.findIndex((a) => a.id === q.correctAnswerId)]);
    await press("Check answer");
    await release(true);
    await idle();
    await click("Try again");
    await click($$(".academy-c-answer")[q.answers.findIndex((a) => a.id === q.correctAnswerId)]);
    await press("Check answer");
    await release();
    await idle();
    await navigates(await ready("Back"));
    w.__lesson = plain.id;
    await mount(<Router><LessonPage /></Router>);
    await press("Continue");
    await release(true);
    await see("Please try again");
    await idle();
    const n = w.__nav.length;
    const el = await press("Continue");
    await release();
    await until(() => w.__nav.length === n + 1, "leaves");
    await tick(40);
    ok(el.getAttribute("aria-busy") === "true", "stays busy while leaving");
    arrive();
    await idle();
    await mount(<Router><CoursePage /></Router>);
    await navigates(await until(() => $(".academy-c-primary"), "course cta"));
  }],
  ["studio", async () => {
    await mount(<Router><CourseStudioPage /></Router>, `lesson=${plain.id}`);
    await type("#lesson-title", "Renamed lesson");
    await failThenSucceed("Save Lesson");
    await navigates($$("a").find((a) => a.textContent?.includes("Import Content"))!);
  }],
  ["photos", async () => {
    const pick = async (input: HTMLInputElement) => {
      const dt = new DataTransfer();
      dt.items.add(new File(["x"], "car.jpg", { type: "image/jpeg" }));
      input.files = dt.files;
      await api("/hold");
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await tick(40);
    };
    let chosen = "";
    await mount(<AcademyMediaField value={NO_MEDIA} onChange={(v) => { chosen = v.mediaId; }} />);
    const up = await ready("Upload photo");
    await settle();
    const before = box(up);
    await pick($<HTMLInputElement>("[data-testid=lesson-photo-input]")!);
    spins(up, before);
    await release(true);
    await see("Simulated failure");
    await idle();
    await click("Try again");
    await until(() => chosen, "uploaded");
    await mount(<MediaPage />);
    const many = await ready("Upload photos");
    await settle();
    const size = box(many);
    await pick($<HTMLInputElement>("input[type=file][multiple]")!);
    spins(many, size);
    await release();
    await idle();
    await click(await until(() => $(".academy-media-card"), "card"));
    await type("#media-alt", "A black car");
    await failThenSucceed("Save changes");
  }],
];

(async () => {
  const results = [];
  for (const [name, run] of cases) {
    try { await run(); results.push({ name }); } catch (err) { results.push({ name, error: String((err as Error).stack ?? err) }); await release(); }
  }
  navigator.sendBeacon("/done", JSON.stringify(results));
})();

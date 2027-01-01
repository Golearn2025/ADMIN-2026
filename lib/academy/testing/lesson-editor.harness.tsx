/** Browser harness for lesson-editor.test.ts. All network calls are mocked. */
import { createRoot, type Root } from "react-dom/client";
import OverviewPage from "../../../app/(admin)/academy/page";
import CataloguePage from "../../../app/(admin)/academy/courses/page";
import CourseStudioPage from "../../../app/(admin)/academy/courses/[courseId]/page";
import TemplateGalleryPage from "../../../app/(admin)/academy/templates/page";
import MediaPage from "../../../app/(admin)/academy/media/page";
import { AcademyStudioChromeProvider } from "../../../components/academy/admin/AcademyStudioChrome";
import { IMPLEMENTED_LESSON_TEMPLATES, type LessonTemplateId } from "../templates";
import { validateLessonWrite } from "../validation/lesson";
import { PREPARED_LESSONS } from "../content/prepared-lessons";
import { storedMediaUrl } from "../media-library/framing";
import "../../../components/academy/admin/academy-studio.css";

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEKAAEALAAAAAABAAEAAAIBRAA7";
const w = window as any;
const progress = { completed: 0, total: 1, percent: 0, label: "0 of 1" };
const saved = { id: "l1", moduleId: "m1", title: "Saved lesson", template: "text", minutes: 3, sortOrder: 0, hasMedia: false, hasPractice: false };
const course = {
  course: { id: "c1", title: "Test course", description: "About", category: "General", audience: "vl_chauffeur", required: true, language: "en-GB", status: "draft", versionStatus: "draft", estimatedDurationMinutes: 20, lessonCount: 1, coverMediaId: null, cover: null },
  modules: [{ id: "m1", title: "01 Welcome", summary: "", sortOrder: 0, lessons: [saved] }],
  versions: [], mediaLibrary: [], canEdit: true,
};
const player = { courseId: "c1", title: "Test course", description: "About", cover: null, progress, modules: [{ id: "m1", title: "Welcome", lessons: [{ ...saved, icon: "shield", status: "not_started" }] }] };
const lessonView = { lesson: { ...saved, icon: "shield", mediaId: null, media: null, content: { statement: "Stored message", body: null, instructions: [] }, courseId: "c1", courseTitle: "Test course", versionStatus: "draft" }, templates: [], mediaLibrary: [], canEdit: true };
const photo = (durable: boolean) => ({ id: "p1", source: "local", durable, category: "General", alt: "Black car", caption: "", focalPoint: { x: 50, y: 40 }, width: 800, height: 600, byteSize: 2048, status: "ready", thumbUrl: PIXEL, displayUrl: PIXEL, originalUrl: PIXEL, objectPosition: "50% 40%", usage: { courseCovers: [], lessons: [] } });

let durable = true;
const SID = "11111111-1111-4111-8111-111111111111";
let hosted = false;
let cover: any = null;
let preparedCourse: any = null;
let signs = 0;
let uploadKeys: string[] = [];
let cats = [{ id: "k1", name: "General", isDefault: true, archived: false }];
const stored = () => ({ ...photo(true), id: SID, source: "hosted", categoryId: "k1", locked: true, thumbUrl: storedMediaUrl(SID, "thumb"), displayUrl: storedMediaUrl(SID, "display") });
let writes: Array<{ method: string; url: string; body: any }> = [];
let confirms = 0;
let confirmAnswer = false;
w.confirm = () => { confirms += 1; return confirmAnswer; };
w.fetch = async (url: string, init?: RequestInit) => {
  const method = init?.method ?? "GET";
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (preparedCourse && method === "GET" && url.includes("/courses/")) return json(preparedCourse);
  if (url.includes("/media/sign")) return json({ urls: { [url.split("ids=")[1]]: `${PIXEL}#${++signs}` }, expiresAt: Date.now() + 300000 });
  if (url.includes("/media/categories")) {
    const body = JSON.parse(String(init?.body));
    const id = url.split("/")[6];
    if (id) cats = cats.map((c) => (c.id === id ? { ...c, ...body } : c));
    else cats = [...cats, { id: "k2", name: body.name, isDefault: false, archived: false }];
    return json({ category: cats[1] });
  }
  if (hosted && method === "GET" && url.includes("/overview")) return json({ courses: [{ ...course.course, cover }], recentActivity: [] });
  if (hosted && method === "GET" && url.includes("/courses?")) return json({ courses: [{ ...course.course, cover }], total: 1 });
  if (hosted && method === "GET" && url.includes("/courses/")) return json({ ...course, course: { ...course.course, coverMediaId: cover?.id ?? null, cover } });
  if (hosted && url.includes("/media")) return json({ items: [stored()], categories: cats, durableStorageReady: true });
  if (method !== "GET") {
    writes.push({ method, url, body: JSON.parse(String(init?.body)) });
    return json(method === "POST" ? { lessonId: "l1" } : lessonView);
  }
  if (url.includes("/media")) return json({ items: [photo(durable)], durableStorageReady: durable });
  if (url.includes("/player/")) return json(player);
  if (url.includes("/lessons/")) return json(lessonView);
  return json(course);
};
w.XMLHttpRequest = class {
  upload = {}; status = 200; responseText = ""; onload: any;
  open() {}
  send(form: FormData) {
    if (hosted) {
      uploadKeys.push(String(form.get("uploadKey")));
      if (uploadKeys.length === 1) { this.status = 503; this.responseText = "{}"; setTimeout(() => this.onload()); return; }
      this.responseText = JSON.stringify({ items: [stored()] }); setTimeout(() => this.onload()); return;
    }
    this.responseText = JSON.stringify({ items: [photo(durable)] }); setTimeout(() => this.onload()); }
};

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
function ok(value: unknown, message: string) { if (!value) throw new Error(message); }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
async function wait(s: string) {
  for (let i = 0; i < 100; i++) { const el = $(s); if (el) return el; await tick(); }
  throw new Error(`Timed out waiting for ${s}`);
}
const preview = () => $(".academy-device-screen")?.textContent ?? "";
function button(label: string) {
  const found = $$("button").find((b) => b.textContent?.trim() === label);
  ok(found, `Missing button ${label}`);
  return found as HTMLButtonElement;
}
async function click(target: string | Element) { ((typeof target === "string" ? button(target) : target) as HTMLElement).click(); await tick(); }
async function type(target: string | Element | null, value: string) {
  const el = (typeof target === "string" ? $(target) : target) as HTMLInputElement;
  ok(el, `Missing field ${target}`);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  await tick(10);
}

let root: Root;
async function mount(node: React.ReactNode, search = "") {
  root?.unmount();
  writes = []; confirms = 0; confirmAnswer = false;
  w.__search = search; w.__nav = [];
  root = createRoot($("#app")!);
  root.render(<div className="academy-studio"><AcademyStudioChromeProvider>{node}</AcademyStudioChromeProvider></div>);
  await tick(60);
}
async function open(template: string) {
  await mount(<CourseStudioPage />, `moduleId=m1&template=${template}`);
  await wait(".academy-device-screen h1");
}
async function choosePhoto() {
  await click("Choose from Media Library");
  await click(await wait(".academy-media-picker .academy-media-card"));
  await click("Use this photograph");
}

const EXPECT: Record<string, { error: string; fill: Array<[string, string]>; live: string; interaction: boolean }> = {
  text: { error: "key message", fill: [["#lesson-statement", "Live message"]], live: "Live message", interaction: false },
  image: { error: "Add a photograph", fill: [["#lesson-body", "Live body"]], live: "Live body", interaction: false },
  do_dont: { error: "Do example", fill: [["#do-1-title", "Smile"], ["#dont-1-title", "Shout"]], live: "Shout", interaction: false },
  interactive_scenario: { error: "Enter the question", fill: [["#practice-quote", "Live quote"], ["#practice-prompt", "Live prompt"], ["[data-answer=answer-a]", "Yes please"], ["[data-answer=answer-b]", "No thanks"]], live: "No thanks", interaction: true },
  knowledge_check: { error: "Enter the question", fill: [["#practice-prompt", "Live prompt"], ["[data-answer=answer-a]", "Ten"], ["[data-answer=answer-b]", "Twenty"]], live: "Twenty", interaction: true },
  conversation_simulation: { error: "dialogue", fill: [["#turn-1-text", "Hello there"], ["#turn-2-text", "Good morning"]], live: "Good morning", interaction: false },
  interactive_checklist: { error: "checklist items", fill: [["#check-1-title", "Fuel"], ["#check-2-title", "Tyres"]], live: "Tyres", interaction: true },
  process_timeline: { error: "two steps", fill: [["#step-1-title", "Park"], ["#step-1-body", "Safely"], ["#step-2-title", "Wait"], ["#step-2-body", "Calmly"]], live: "Calmly", interaction: false },
  rules_policy: { error: "one rule", fill: [["#rule-1-title", "Privacy"], ["#rule-1-body", "Keep it private"]], live: "Keep it private", interaction: false },
};

async function templateCase(template: LessonTemplateId) {
  const spec = EXPECT[template];
  durable = true;
  await open(template);
  ok(preview().includes("Your lesson title"), "new lesson shown immediately");
  ok(button("Lesson preview").getAttribute("aria-pressed") === "true", "lesson preview is default");
  ok(!$("[role=alert]"), "no errors on open");
  const sections = $$(".academy-editor-section > h3").map((h) => h.textContent);
  ok(sections.slice(0, 3).join() === "Lesson details,Photography and media,Lesson content", "sections");
  ok(sections.includes("Interaction and feedback") === spec.interaction, "interaction section only when relevant");
  ok(!$<HTMLDetailsElement>("details.academy-advanced")!.open, "advanced collapsed");
  ok($$(".academy-primary-btn").length === 1, "one primary button");
  ok(!/Statement|Replace|Adjust framing/.test($(".academy-editor")!.textContent!), "no technical or premature controls");
  const height = $(".academy-dropzone")!.getBoundingClientRect().height;
  ok(height >= 180 && height <= 220, `dropzone height ${height}`);

  await click("Save Lesson");
  const summary = $(".academy-error-summary")?.textContent ?? "";
  ok(summary.includes("lesson title") && summary.includes(spec.error), `validation: ${summary}`);
  ok(writes.length === 0, "invalid save writes nothing");

  await type("#lesson-title", "Live title");
  ok(preview().includes("Live title"), "live title");
  for (const [field, value] of spec.fill) await type(field, value);
  await type("#lesson-body", "First paragraph\n\nSecond paragraph");
  ok($$(".academy-device-screen .academy-c-para").map((p) => p.textContent).join("|") === "First paragraph|Second paragraph", "separate paragraphs");
  for (const [field, value] of spec.fill) if (field === "#lesson-body") await type(field, value);
  ok(preview().includes(spec.live), "live content");

  if (spec.interaction && template !== "interactive_checklist") {
    await click("Correct feedback");
    await type("#feedback-correct-title", "Spot on");
    ok(preview().includes("Spot on"), "live correct feedback");
    await click("Incorrect feedback");
    await type("#feedback-review-body", "Look again");
    ok(preview().includes("Look again"), "live review feedback");
    await click("Question");
    await click($(".academy-c-answer")!);
    await click("Check answer");
    ok(preview().includes("Spot on"), "interactive feedback");
  }
  if (template === "interactive_checklist") {
    await click($(".academy-c-check-item input")!);
    ok($<HTMLInputElement>(".academy-c-check-item input")!.checked, "checklist interactive");
  }

  await choosePhoto();
  ok($(".academy-c-hero img"), "live photo");
  await click("Adjust framing");
  await type(".academy-framing input", "20");
  ok($<HTMLImageElement>(".academy-c-hero img")!.style.objectPosition.startsWith("20%"), "live framing");

  await click("Course preview");
  ok(!preview().includes("Live title"), "course preview");
  await click("Lesson preview");
  ok(preview().includes("Live title"), "back to lesson preview");

  await click("Cancel");
  ok(confirms === 1 && w.__nav.length === 0, "discard warning keeps editor");
  ok(writes.length === 0, "nothing written before save");
  await click("Save Lesson");
  await tick(80);
  ok(writes.length === 1 && writes[0].method === "POST", "one explicit save");
  const result = validateLessonWrite(writes[0].body);
  ok(result.ok, `payload valid: ${JSON.stringify(result)}`);
  ok(writes[0].body.template === template, "template saved");
}

const cases: Array<[string, () => Promise<void>]> = IMPLEMENTED_LESSON_TEMPLATES.map((t) => [`create ${t}`, () => templateCase(t)]);
cases.push(
  ["edit saved lesson", async () => {
    await mount(<CourseStudioPage />);
    await click(await wait(".academy-lesson-item"));
    await wait("#lesson-title");
    await tick();
    ok(preview().includes("Stored message"), "saved lesson previewed");
    await type("#lesson-title", "Edited");
    ok(preview().includes("Edited"), "edit previewed");
    await click("Save Lesson");
    ok(writes.length === 1 && writes[0].method === "PATCH", "patch");
  }],
  ["upload preview-only photo", async () => {
    durable = false;
    await open("text");
    await type("#lesson-title", "Upload");
    await type("#lesson-body", "Body");
    const input = $<HTMLInputElement>("[data-testid=lesson-photo-input]")!;
    const data = new DataTransfer();
    data.items.add(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    input.files = data.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(".academy-c-hero img");
    await click("Save Lesson");
    ok(writes.length === 0 && $(".academy-error-summary")!.textContent!.includes("preview only"), "preview-only blocked");
    await click("Remove");
    ok(!$(".academy-c-hero img") && $(".academy-dropzone"), "removed");
    confirmAnswer = true;
    await click("Cancel");
    ok(w.__nav.length === 1, "discard confirmed");
  }],
  ["gallery", async () => {
    await mount(<TemplateGalleryPage />, "courseId=c1&moduleId=m1");
    const cards = $$(".academy-template-card");
    ok(cards.length === 11, "eleven cards");
    ok($$(".academy-template-card:disabled").length === 2, "two locked");
    ok(new Set(cards.map((c) => Math.round(c.getBoundingClientRect().height))).size === 1, "equal heights");
    for (const el of $$(".academy-template-preview")) {
      const box = el.getBoundingClientRect();
      for (const child of Array.from(el.children)) {
        const r = child.getBoundingClientRect();
        ok(r.top >= box.top && r.bottom <= box.bottom, `miniature overflows: ${el.textContent}`);
      }
    }
    await click(cards[4]);
    await click("Use template →");
    ok(writes.length === 0 && w.__nav[0].includes("template=conversation_simulation"), "gallery navigates only");
  }],
  ["media library", async () => {
    durable = false;
    await mount(<MediaPage />);
    await click(await wait(".academy-media-card"));
    ok(document.body.textContent!.includes("Preview only for now"), "notice");
    ok(document.body.textContent!.includes("Where it is used"), "usage");
    await click("Adjust framing");
    ok($(".academy-framing"), "framing");
  }],
  ["signed URL renewal keeps unsaved lesson", async () => {
    hosted = true;
    await open("text");
    await type("#lesson-title", "Unsaved title");
    await type("#lesson-body", "Unsaved body");
    const input = $<HTMLInputElement>("[data-testid=lesson-photo-input]")!;
    const data = new DataTransfer();
    data.items.add(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    input.files = data.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const img = (await wait(".academy-c-hero img[src]")) as HTMLImageElement;
    ok(uploadKeys.length === 2 && uploadKeys[0] && uploadKeys[0] === uploadKeys[1], "retry reuses upload key");
    const first = img.getAttribute("src");
    ok(first?.startsWith(PIXEL), "signed url used");
    const realNow = Date.now;
    Date.now = () => realNow() + 280000;
    window.dispatchEvent(new Event("online"));
    await tick(100);
    Date.now = realNow;
    ok($(".academy-c-hero img") === img && img.getAttribute("src") !== first, "renewed in place");
    ok($<HTMLInputElement>("#lesson-title")!.value === "Unsaved title" && preview().includes("Unsaved body"), "draft kept");
    ok(writes.length === 0, "renewal writes nothing");
    await click("Save Lesson");
    ok(writes[0].body.mediaObjectPosition === "50% 40%" && !JSON.stringify(writes[0].body).includes("data:"), "framing saved without signed url");
  }],
  ["hosted library and categories", async () => {
    await mount(<MediaPage />);
    await click(await wait(".academy-media-card"));
    ok($<HTMLInputElement>("#media-alt")!.matches(":disabled") && !$<HTMLSelectElement>("#media-category")!.matches(":disabled"), "locked details");
    await click("Manage categories");
    await type("[aria-label='New category name']", "Events");
    await click("Add category");
    await click(await wait("[aria-label='Rename Events']"));
    await type("[aria-label='New name for Events']", "Galas");
    await click("Save");
    await click(await wait("[aria-label='Archive Galas']"));
    await wait("[aria-label='Restore Galas']");
    ok(!$("[aria-label='Archive General']"), "default protected");
  }],
  ["saved course cover with fallback", async () => {
    const surfaces: Array<[string, () => React.ReactElement]> = [[".academy-continue-photo", OverviewPage], [".academy-course-hero", CataloguePage], [".academy-editor-empty-photo", CourseStudioPage]];
    const realNow = Date.now;
    let shift = 300000;
    Date.now = () => realNow() + shift;
    for (const [frame, Page] of surfaces) {
      const page = <Page />;
      cover = { id: SID, alt: "Cover", src: storedMediaUrl(SID, "display"), webpSrc: null, missing: false, objectPosition: "20% 70%" };
      await mount(page);
      const img = (await wait(`${frame} img[src]`)) as HTMLImageElement;
      const first = img.getAttribute("src");
      ok(first?.startsWith(PIXEL) && img.style.objectPosition === "20% 70%", `${frame} shows cover`);
      shift += 280000;
      window.dispatchEvent(new Event("online"));
      await tick(100);
      ok(img.getAttribute("src") !== first, `${frame} renews`);
      cover = null;
      root.unmount();
      await mount(page);
      await wait(`${frame} img[src*="foundation-arrival"]`);
    }
    Date.now = realNow;
    hosted = false;
  }],
  ["prepared lesson saves once", async () => {
    const lesson = PREPARED_LESSONS["foundation-1-1"];
    const build = (lessons: any[]) => ({ ...course, modules: [{ ...course.modules[0], id: lesson.moduleId, lessons }], mediaLibrary: [{ id: lesson.mediaId, alt: "Cover", src: storedMediaUrl(lesson.mediaId, "display"), webpSrc: null, missing: false, objectPosition: "50% 40%" }] });
    preparedCourse = build([]);
    w.__course = lesson.courseId;
    await mount(<CourseStudioPage />, "prepared=foundation-1-1");
    await wait(".academy-c-hero img[src]");
    ok($$(".academy-device-screen .academy-c-para").map((p) => p.textContent).join("|") === lesson.paragraphs.join("|"), "all paragraphs");
    ok(preview().includes(lesson.statement) && writes.length === 0, "unsaved");
    await click("Save Lesson");
    await tick(80);
    const body = writes[0]?.body;
    ok(writes.length === 1 && writes[0].url.includes(lesson.moduleId) && body.preparedKey === "foundation-1-1" && body.mediaId === lesson.mediaId, "one save");
    root.unmount();
    preparedCourse = build([{ ...saved, moduleId: lesson.moduleId, title: lesson.title }]);
    await mount(<CourseStudioPage />, "prepared=foundation-1-1");
    await wait("#lesson-title");
    ok(document.body.textContent!.includes("already been saved") && !document.body.textContent!.includes("Not saved") && writes.length === 0, "no duplicate");
    root.unmount();
    preparedCourse = null;
    w.__course = "";
  }]
);

(async () => {
  const results = [];
  for (const [name, run] of cases) {
    try { await run(); results.push({ name }); } catch (err) { results.push({ name, error: String((err as Error).stack ?? err) }); }
  }
  navigator.sendBeacon("/done", JSON.stringify(results));
})();

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createRequire } from "node:module";
import { draftToPayload, draftToPlayerLesson, newLessonDraft, validateLessonDraft } from "./lesson-draft";
import { findPreparedLesson, findSavedPreparedLesson, PREPARED_LESSONS, preparedLessonDraft } from "./content/prepared-lessons";
import { storedMediaUrl } from "./media-library/framing";
import { splitParagraphs } from "./paragraphs";
import type { CourseBuilderView } from "./contracts";
import { IMPLEMENTED_LESSON_TEMPLATES } from "./templates";

const context = { id: "new", courseId: "c", courseTitle: "C", moduleTitle: "M", number: 1, totalLessons: 1 };

describe("Lesson draft", () => {
  for (const template of IMPLEMENTED_LESSON_TEMPLATES) {
    it(`previews and validates an empty ${template} draft`, () => {
      const draft = newLessonDraft(template);
      assert.ok(validateLessonDraft(draft).length >= 2);
      const view = draftToPlayerLesson({ ...draft, title: "Hello" }, context);
      assert.equal(view.title, "Hello");
      assert.equal(view.template, template);
      assert.equal(draftToPayload(draft).statement, "");
    });
  }
});

it("splits lesson text into paragraphs", () => {
  assert.deepEqual(splitParagraphs("One.\n\nTwo.\r\n  \nThree."), ["One.", "Two.", "Three."]);
  assert.deepEqual(splitParagraphs(null), []);
});

it("prepared lesson 1.1 is scoped, valid and exact", () => {
  const lesson = PREPARED_LESSONS["foundation-1-1"];
  assert.equal(findPreparedLesson("foundation-1-1", lesson.courseId, lesson.moduleId), lesson);
  assert.equal(findPreparedLesson("foundation-1-1", "other"), null);
  assert.equal(findPreparedLesson("foundation-1-1", lesson.courseId, "other"), null);
  assert.equal(findPreparedLesson("toString", lesson.courseId), null);
  assert.ok(findSavedPreparedLesson(lesson, [{ title: " welcome to  vantage lane" }]));
  assert.equal(findSavedPreparedLesson(lesson, [{ title: "Other" }]), null);
  const mediaLibrary = [{ id: lesson.mediaId, alt: "Cover", src: storedMediaUrl(lesson.mediaId, "display"), webpSrc: null, missing: false, objectPosition: "50% 40%" }];
  const draft = preparedLessonDraft(lesson, { mediaLibrary } as unknown as CourseBuilderView);
  assert.deepEqual(validateLessonDraft(draft), []);
  const payload = draftToPayload(draft);
  assert.deepEqual([payload.title, payload.template, payload.minutes, payload.mediaId], ["Welcome to Vantage Lane", "image", 2, lesson.mediaId]);
  assert.equal(payload.statement, "Every journey begins before the passenger enters the vehicle.");
  const paragraphs = splitParagraphs(payload.body as string);
  assert.equal(paragraphs.length, 13);
  assert.equal(paragraphs.filter((p) => p.includes(" — ")).length, 5);
  assert.ok(paragraphs[7].includes("passenger’s"));
});

const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));

it("lesson editor interactions in a headless browser", { skip: chrome ? false : "Chrome is not installed", timeout: 90000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "academy-editor-"));
  // esbuild ships with tsx, the Academy test runner.
  const { build } = createRequire(createRequire(join(process.cwd(), "package.json")).resolve("tsx"))("esbuild");
  await build({
    entryPoints: { app: "lib/academy/testing/lesson-editor.harness.tsx" },
    bundle: true, outdir: dir, jsx: "automatic", logLevel: "error", external: ["/academy/*"],
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "next-stubs",
      setup(b: any) {
        b.onResolve({ filter: /^next\/(link|navigation)$/ }, (a: any) => ({ path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a: any) => ({
          loader: "js", resolveDir: process.cwd(),
          contents: a.path === "next/link"
            ? 'import {createElement} from "react"; export default (p) => createElement("a", p);'
            : 'const go=(u)=>window.__nav.push(u); const r={push:go,replace:go,back(){}}; export const useRouter=()=>r; export const useParams=()=>({courseId:window.__course||"c1"}); export const useSearchParams=()=>new URLSearchParams(window.__search); export const usePathname=()=>"/academy";',
        }));
      },
    }],
  });
  let finish: (body: string) => void = () => undefined;
  const done = new Promise<string>((resolve) => { finish = resolve; });
  const server = createServer((req, res) => {
    if (req.url === "/done") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => { res.end(); finish(body); });
    } else if (req.url === "/app.js" || req.url === "/app.css") {
      res.setHeader("content-type", req.url.endsWith("js") ? "text/javascript" : "text/css");
      res.end(readFileSync(join(dir, req.url)));
    } else if (req.url === "/") {
      res.setHeader("content-type", "text/html");
      res.end('<!doctype html><meta charset="utf-8"><style>*,::before,::after{box-sizing:border-box;border:0 solid;margin:0;padding:0}button{font:inherit;background:none}</style><link rel="stylesheet" href="/app.css"><div id="app"></div><script src="/app.js"></script>');
    } else { res.statusCode = 404; res.end(); }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  const browser = spawn(chrome!, ["--headless=new", "--disable-gpu", "--no-first-run", "--window-size=1440,1000", `--user-data-dir=${join(dir, "profile")}`, `http://127.0.0.1:${port}/`], { stdio: "ignore" });
  const timer = setTimeout(() => finish('[{"name":"harness","error":"timed out"}]'), 60000);
  try {
    const results: Array<{ name: string; error?: string }> = JSON.parse(await done);
    for (const result of results) await t.test(result.name, () => assert.equal(result.error, undefined));
    assert.equal(results.length, 17);
  } finally {
    clearTimeout(timer);
    const exited = new Promise((r) => browser.once("exit", r));
    browser.kill();
    await exited;
    server.closeAllConnections();
    server.close();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temporary files only */ }
  }
});

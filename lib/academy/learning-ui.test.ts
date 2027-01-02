import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { it } from "node:test";
import { academyOverview } from "./facade";
import { isLearningLesson } from "./learning";
import { checkQuestions } from "./programme/bank";
import { lessonsForVersion } from "./services/helpers";
import { changeEnrolments, getLearnerProfile, getLearning, getMyCourse, listMyCourses, openMyLesson, recordMyProgress } from "./services/learning";
import { changeLifecycle, getWorkspace } from "./services/programme";
import { listLessons } from "./services/lessons";
import { learningFixture } from "./testing/learning-fixture";

const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const shots = process.env.ACADEMY_SHOTS;
const extraCss = process.env.ACADEMY_SHOTS_CSS;

for (const [viewport, width, height] of [["desktop", 1440, 1000], ["mobile", 390, 844]] as const)
it(`publishing and learning on ${viewport}`, { skip: chrome ? false : "Chrome is not installed", timeout: 150000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "academy-learning-"));
  const f = await learningFixture();
  const { repo, courseId, ctx } = f;
  const require = createRequire(join(process.cwd(), "package.json"));
  const { build } = createRequire(require.resolve("tsx"))("esbuild");
  await build({
    entryPoints: { app: "lib/academy/testing/learning.harness.tsx" },
    bundle: true, outdir: dir, jsx: "automatic", logLevel: "error", external: ["/academy/*"],
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    plugins: [{
      name: "next-stubs",
      setup(b: any) {
        b.onResolve({ filter: /^next\/(link|navigation)$/ }, (a: any) => ({ path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a: any) => ({
          loader: "js", resolveDir: process.cwd(),
          contents: a.path === "next/link"
            ? 'import {createElement} from "react"; export default (p) => createElement("a", p);'
            : 'const r={push:(u)=>window.__go(u),replace(){},back(){}}; export const useRouter=()=>r; export const useParams=()=>({}); export const useSearchParams=()=>new URLSearchParams(window.__search); export const usePathname=()=>"/academy";',
        }));
      },
    }],
  });

  const who = (personId: string) => ({ organizationId: "org", authUserId: "auth", personId });
  const ada = who("driver-ada-cole");
  const enrolmentOf = (p: string) => repo.read().enrolments.find((e) => e.learnerKey === p)!.id;
  const lessons = lessonsForVersion(repo.read(), repo.read().versions[0].id).filter(isLearningLesson);
  const finish = async (p: string, list: typeof lessons) => {
    for (const l of list) {
      for (const q of checkQuestions(l.content)) await recordMyProgress(who(p), enrolmentOf(p), l.id, { action: "answer", answerId: q.correctAnswerId });
      await recordMyProgress(who(p), enrolmentOf(p), l.id, { action: "complete", checkedItemIds: l.content.checklist?.items.map((i) => i.id) ?? [] });
    }
  };
  let cdp: (method: string, params: object) => Promise<any> = async () => undefined;

  async function route(path: string, q: URLSearchParams, body: any) {
    if (path === "/shot") {
      if (shots) writeFileSync(join(shots, `${viewport}-${q.get("name")}.png`), Buffer.from((await cdp("Page.captureScreenshot", {})).data, "base64"));
      return true;
    }
    if (path === "/approve") { f.approve(); return true; }
    if (path === "/advance") {
      const mod = lessons.filter((l) => l.moduleId === lessons[0].moduleId);
      await finish("driver-ada-cole", mod.slice(1, -1));
      await finish("driver-ben-hart", lessons);
      await finish("driver-cara-moss", lessons.slice(0, 30));
      return { course: enrolmentOf("driver-ada-cole"), lesson: mod[mod.length - 1].id };
    }
    if (path === "/api/admin/academy/lessons") return listLessons({ all: q.get("all") === "1" });
    if (path.endsWith("/overview")) return academyOverview(ctx);
    if (path.endsWith("/enrolments")) return body ? changeEnrolments(ctx, body) : q.get("person") ? getLearnerProfile(ctx, q.get("person")!) : getLearning(ctx);
    if (path.endsWith("/lifecycle")) return changeLifecycle(ctx, courseId, body);
    if (path.endsWith("/programme")) return getWorkspace(ctx, courseId, q.get("source"), q.get("version"));
    const [, , , , e, , l] = path.split("/");
    if (l) return body.action === "open" ? openMyLesson(ada, e, l) : recordMyProgress(ada, e, l, body);
    return e ? getMyCourse(ada, e) : listMyCourses(ada);
  }

  let finishRun: (body: string) => void = () => undefined;
  const done = new Promise<string>((resolve) => { finishRun = resolve; });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    const path = url.pathname;
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    if (path === "/done") { res.end(); finishRun(raw); return; }
    if (path === "/app.js" || path === "/app.css") {
      res.setHeader("content-type", path.endsWith("js") ? "text/javascript" : "text/css");
      res.end((path.endsWith("css") && extraCss ? readFileSync(extraCss, "utf8") : "") + readFileSync(join(dir, path), "utf8"));
    } else if (path === "/") {
      res.setHeader("content-type", "text/html");
      res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>html{background:#faf9f7!important}*,::before,::after{box-sizing:border-box;border:0 solid;margin:0;padding:0}body{font-family:system-ui;background:#faf9f7!important}button{font:inherit;background:none}ul,ol{list-style:none}img{display:block;max-width:100%}.academy-studio:has(> .academy-page){padding:20px}</style><link rel="stylesheet" href="/app.css"><div id="app"></div><script>window.__course="${courseId}"</script><script src="/app.js"></script>`);
    } else if (path.startsWith("/academy/")) {
      const file = join("public", normalize(path));
      if (!existsSync(file)) res.statusCode = 404;
      res.end(existsSync(file) ? readFileSync(file) : undefined);
    } else {
      try {
        const out = await route(path, url.searchParams, raw ? JSON.parse(raw) : null);
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(out));
      } catch (e: any) {
        res.statusCode = e.status ?? 400;
        res.end(JSON.stringify({ error: e.message }));
      }
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  const browser = spawn(chrome!, ["--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${join(dir, "profile")}`, "about:blank"], { stdio: "ignore" });
  const timer = setTimeout(() => finishRun('[{"name":"harness","error":"timed out"}]'), 120000);
  let socket: any;
  try {
    const portFile = join(dir, "profile", "DevToolsActivePort");
    while (!existsSync(portFile) || !readFileSync(portFile, "utf8")) await new Promise((r) => setTimeout(r, 50));
    const targets = await (await fetch(`http://127.0.0.1:${readFileSync(portFile, "utf8").split("\n")[0]}/json`)).json();
    socket = new (require("ws"))(targets.find((x: any) => x.type === "page").webSocketDebuggerUrl);
    await new Promise((r) => socket.once("open", r));
    let n = 0;
    const waiting = new Map<number, (v: any) => void>();
    socket.on("message", (m: Buffer) => { const d = JSON.parse(m.toString()); waiting.get(d.id)?.(d.result); });
    cdp = (method, params) => new Promise((r) => { waiting.set(++n, r); socket.send(JSON.stringify({ id: n, method, params })); });
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: viewport === "mobile" });
    await cdp("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    const results: Array<{ name: string; error?: string }> = JSON.parse(await done);
    for (const result of results) await t.test(result.name, () => assert.equal(result.error, undefined));
    assert.equal(results.length, 7);
    assert.equal(repo.read().versions.length, 2);
  } finally {
    clearTimeout(timer);
    socket?.close();
    const exited = new Promise((r) => browser.once("exit", r));
    browser.kill();
    await exited;
    server.closeAllConnections();
    server.close();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temporary files only */ }
  }
});

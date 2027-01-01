import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { it } from "node:test";
import { buildCertificatePdf } from "./programme/certificate-pdf";
import { sampleCertificate } from "./programme/certificates";
import { certificateLesson } from "./programme/workspace";
import { getCourseBuilder } from "./services/courses";
import { getLessonBuilder, updateLesson } from "./services/lessons";
import { getPreviewCourse } from "./services/preview";
import { MIGRATION_PENDING, confirmImport, editWorkspace, getWorkspace, importContext, previewImport, simulateExam } from "./services/programme";
import { foundationFixture } from "./testing/foundation-fixture";

const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));

it("programme workspace in a headless browser", { skip: chrome ? false : "Chrome is not installed", timeout: 150000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "academy-programme-"));
  const { repo, courseId, mediaId, ctx } = foundationFixture();
  const initial = JSON.stringify(repo.read());
  const { build } = createRequire(createRequire(join(process.cwd(), "package.json")).resolve("tsx"))("esbuild");
  await build({
    entryPoints: { app: "lib/academy/testing/programme.harness.tsx" },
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
            : `const go=(u)=>window.__nav.push(u); const r={push:go,replace:go,back(){}}; export const useRouter=()=>r; export const useParams=()=>({courseId:"${courseId}"}); export const useSearchParams=()=>new URLSearchParams(window.__search); export const usePathname=()=>"/academy";`,
        }));
      },
    }],
  });

  let pending = false;
  async function route(path: string, q: URLSearchParams, body: any) {
    if (path === "/pending") return (pending = q.has("on"));
    if (pending && path.endsWith("/import")) {
      if (!body) return { ...(await importContext(ctx, courseId)), pending: MIGRATION_PENDING };
      const p = await previewImport(ctx, courseId, body);
      p.plan!.canImport = false;
      p.plan!.warnings.unshift({ where: "Import paused", message: MIGRATION_PENDING });
      return p;
    }
    if (path === "/unchanged") return JSON.stringify(repo.read()) === initial;
    if (path.includes("/media")) return { durableStorageReady: true, items: [{ id: mediaId, source: "local", durable: true, category: "General", alt: "Black car", caption: "", focalPoint: { x: 50, y: 40 }, width: 800, height: 600, byteSize: 2048, status: "ready", thumbUrl: "/academy/photos/01-welcome.jpg", displayUrl: "/academy/photos/01-welcome.jpg", originalUrl: "/academy/photos/01-welcome.jpg", objectPosition: "50% 40%", usage: { courseCovers: [], lessons: [] } }] };
    if (path.includes("/player/")) return getPreviewCourse(courseId);
    if (path.includes("/lessons/")) {
      const id = path.split("/").pop()!;
      if (body && !body.expectedRevision) throw new Error("missing revision");
      return body ? updateLesson(id, body, "admin") : getLessonBuilder(id);
    }
    const sub = path.split("/programme")[1];
    if (sub === undefined) return getCourseBuilder(courseId);
    if (sub === "/import") return !body ? importContext(ctx, courseId) : body.action === "confirm" ? confirmImport(ctx, courseId, body) : previewImport(ctx, courseId, body);
    if (sub === "/simulation") return simulateExam(ctx, courseId, body);
    if (sub === "/certificate") return buildCertificatePdf(sampleCertificate(body.certificate ?? certificateLesson(await getWorkspace(ctx, courseId, body.source))!.content.certificate!, new Date().toISOString()));
    return body ? editWorkspace(ctx, courseId, body) : getWorkspace(ctx, courseId, q.get("source"));
  }

  let finish: (body: string) => void = () => undefined;
  const done = new Promise<string>((resolve) => { finish = resolve; });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    const path = url.pathname;
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    if (path === "/done") { res.end(); finish(raw); return; }
    if (path === "/app.js" || path === "/app.css") {
      res.setHeader("content-type", path.endsWith("js") ? "text/javascript" : "text/css");
      res.end(readFileSync(join(dir, path)));
    } else if (path === "/") {
      res.setHeader("content-type", "text/html");
      res.end(`<!doctype html><meta charset="utf-8"><style>*,::before,::after{box-sizing:border-box;border:0 solid;margin:0;padding:0}button{font:inherit;background:none}ul,ol{list-style:none}img{display:block;max-width:100%}</style><link rel="stylesheet" href="/app.css"><div id="app"></div><script>window.__course="${courseId}"</script><script src="/app.js"></script>`);
    } else if (path.startsWith("/academy/")) {
      const file = join("public", normalize(path));
      if (!existsSync(file)) res.statusCode = 404;
      res.end(existsSync(file) ? readFileSync(file) : undefined);
    } else {
      try {
        const out = await route(path, url.searchParams, raw ? JSON.parse(raw) : null);
        res.setHeader("content-type", Buffer.isBuffer(out) ? "application/pdf" : "application/json");
        res.end(Buffer.isBuffer(out) ? out : JSON.stringify(out));
      } catch (e: any) {
        res.statusCode = e.status ?? 400;
        res.end(JSON.stringify({ error: e.message, errors: e.errors }));
      }
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  const browser = spawn(chrome!, ["--headless=new", "--disable-gpu", "--no-first-run", "--window-size=1440,1000", `--user-data-dir=${join(dir, "profile")}`, `http://127.0.0.1:${port}/`], { stdio: "ignore" });
  const timer = setTimeout(() => finish('[{"name":"harness","error":"timed out"}]'), 120000);
  try {
    const results: Array<{ name: string; error?: string }> = JSON.parse(await done);
    for (const result of results) await t.test(result.name, () => assert.equal(result.error, undefined));
    assert.equal(results.length, 12);
    const after = repo.read();
    assert.equal(after.lessons.length, 94);
    assert.equal(after.modules.length, 12);
    assert.equal(after.enrolments.length + after.progress.length, 0);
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

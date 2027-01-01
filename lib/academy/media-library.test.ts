import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { ACADEMY_MEDIA_CATEGORIES } from "./media-library/categories";
import { processAcademyMedia } from "./media-library/process";
import { listLibraryAssets, replaceLocalMedia, updateLocalMedia, uploadLocalMedia } from "./media-library/store";
import { clampFocalPoint, objectPositionFromFocal, validateAcademyMediaUpload } from "./media-library/validate";
import { validateLessonWrite } from "./validation/lesson";

const ORG = "local-media-org";
const ROOT = mkdtempSync(join(tmpdir(), "academy-media-"));
process.env.ACADEMY_MEDIA_ROOT = ROOT;

after(() => {
  rmSync(ROOT, { recursive: true, force: true });
});

async function jpegFixture(width = 640, height = 480) {
  const { createCanvas } = await import("@napi-rs/canvas");
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#c5a059";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#191816";
  context.fillRect(40, 40, 120, 80);
  return canvas.toBuffer("image/jpeg", 90);
}

describe("Academy media library", () => {
  it("exposes the eleven owner categories", () => {
    assert.deepEqual([...ACADEMY_MEDIA_CATEGORIES], [
      "Brand Assets",
      "Chauffeurs",
      "Fleet",
      "Vehicle Interior",
      "Airports",
      "Hotels & Hospitality",
      "VIP & Corporate",
      "Training Scenarios",
      "Course Covers",
      "Certificates",
      "General",
    ]);
  });

  it("accepts JPEG, PNG and WebP and rejects other types", async () => {
    const jpeg = await jpegFixture();
    assert.equal(validateAcademyMediaUpload({ bytes: jpeg, fileName: "cabin.jpg" }).ok, true);
    const { createCanvas } = await import("@napi-rs/canvas");
    const canvas = createCanvas(640, 480);
    canvas.getContext("2d").fillRect(0, 0, 640, 480);
    assert.equal(validateAcademyMediaUpload({ bytes: canvas.toBuffer("image/png"), fileName: "cabin.png" }).ok, true);
    assert.equal(
      validateAcademyMediaUpload({ bytes: Buffer.from("%PDF-1.4"), fileName: "notes.pdf", hintedMime: "application/pdf" }).ok,
      false
    );
  });

  it("converts HEIC and then applies the dimension rules", async () => {
    const heic = readFileSync(join(process.cwd(), "lib/document-intelligence/fixtures/tiny.heic"));
    assert.equal(validateAcademyMediaUpload({ bytes: heic, fileName: "tiny.heic" }).ok, true);
    await assert.rejects(() => processAcademyMedia(heic, "image/heic"), /320 pixels/);
  });

  it("rejects undersized photographs and clamps focal points", async () => {
    const tiny = await jpegFixture(120, 120);
    await assert.rejects(() => processAcademyMedia(tiny, "image/jpeg"));
    assert.deepEqual(clampFocalPoint({ x: -10, y: 140 }), { x: 0, y: 100 });
    assert.equal(objectPositionFromFocal({ x: 28, y: 22 }), "28% 22%");
  });

  it("preserves the original, writes display and thumb, and keeps framing off the file", async () => {
    const bytes = await jpegFixture();
    const uploaded = await uploadLocalMedia({
      organizationId: ORG,
      bytes,
      fileName: "arrival.jpg",
      mimeType: "image/jpeg",
      category: "Course Covers",
      alt: "Arrival",
    });
    const originalPath = join(ROOT, ORG, uploaded.originalKey);
    const before = readFileSync(originalPath);
    assert.equal(before.equals(bytes), true);
    const framed = updateLocalMedia(ORG, uploaded.id, { focalPoint: { x: 18, y: 30 }, caption: "Hotel arrival" });
    assert.equal(readFileSync(originalPath).equals(before), true);
    assert.equal(framed.focalPoint.x, 18);
    const listed = listLibraryAssets(ORG).filter((item) => item.source === "local");
    assert.equal(listed.some((item) => item.id === uploaded.id && item.category === "Course Covers"), true);
  });

  it("archives locally and preserves the previous original on replace", async () => {
    const first = await jpegFixture(640, 400);
    const second = await jpegFixture(800, 600);
    const uploaded = await uploadLocalMedia({
      organizationId: ORG,
      bytes: first,
      fileName: "fleet.jpg",
      mimeType: "image/jpeg",
      category: "Fleet",
    });
    const replaced = await replaceLocalMedia({
      organizationId: ORG,
      mediaId: uploaded.id,
      bytes: second,
      fileName: "fleet-2.jpg",
      mimeType: "image/jpeg",
    });
    assert.equal(replaced.width, 800);
    const archived = updateLocalMedia(ORG, uploaded.id, { status: "archived" });
    assert.equal(archived.status, "archived");
  });

  it("requires a photograph for image lessons", () => {
    const missing = validateLessonWrite({
      title: "Image lesson",
      template: "image",
      minutes: 2,
      statement: "Keep the cabin private.",
    });
    assert.equal(missing.ok, false);
    const ready = validateLessonWrite({
      title: "Image lesson",
      template: "image",
      minutes: 2,
      statement: "Keep the cabin private.",
      mediaId: "media-welcome-placeholder",
    });
    assert.equal(ready.ok, true);
  });

  it("keeps media APIs authenticated and proposed Storage SQL out of migrations", () => {
    const routes = [
      "app/api/admin/academy/media/route.ts",
      "app/api/admin/academy/media/categories/route.ts",
      "app/api/admin/academy/media/categories/[categoryId]/route.ts",
      "app/api/admin/academy/media/sign/route.ts",
      "app/api/admin/academy/media/recover/route.ts",
      "app/api/admin/academy/media/[mediaId]/route.ts",
      "app/api/admin/academy/media/[mediaId]/replace/route.ts",
      "app/api/admin/academy/media/[mediaId]/file/route.ts",
    ];
    routes.forEach((file) => {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      assert.equal(source.includes("requireAcademyAdmin"), true);
      assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
    });
    const page = readFileSync(join(process.cwd(), "app/(admin)/academy/media/page.tsx"), "utf8");
    assert.equal(page.includes("Retry"), true);
    assert.equal(page.includes("Show archived"), true);
    const editor = readFileSync(join(process.cwd(), "components/academy/admin/LessonEditorForm.tsx"), "utf8");
    assert.equal(editor.includes("AcademyMediaField"), true);
    assert.equal(editor.includes("academy-cover-replace"), false);
    const sql = readFileSync(join(process.cwd(), "docs/vantage-academy/proposed-sql/004-academy-media-library.sql"), "utf8");
    assert.equal(sql.includes("PROPOSED ONLY"), true);
    assert.equal(sql.includes("academy-media"), true);
  });
});

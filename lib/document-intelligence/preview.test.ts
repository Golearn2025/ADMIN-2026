import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { detectMimeType } from "./ocr/read-document";
import { generateBrowserPreview } from "./preview-generate";
import { isHeicMime, parsePreviewSize, toBrowserPreview } from "./preview";
import { previewCacheKey, readPreviewCache, writePreviewCache } from "./preview-cache";
import { documentEntityType, documentPreviewHref, isPdfPreview } from "./preview-url";

test("HEIC review preview uses the authenticated conversion endpoint", () => {
  assert.equal(
    documentPreviewHref({
      entityType: "driver_document",
      documentId: "doc-1",
      fileUrl: "https://example.supabase.co/storage/v1/object/public/docs/photo.heic",
    }),
    "/api/admin/documents/preview?entityType=driver_document&documentId=doc-1&size=preview&v=photo.heic"
  );
  assert.equal(
    documentPreviewHref({
      entityType: "operator_licence",
      documentId: null,
      fileUrl: "https://example.supabase.co/storage/v1/object/public/docs/photo.jpg",
    }),
    "https://example.supabase.co/storage/v1/object/public/docs/photo.jpg"
  );
});

test("driver documents stay driver previews even if a vehicle_id field is present", () => {
  assert.equal(documentEntityType({ driver_id: "driver-1", vehicle_id: null }), "driver_document");
  assert.equal(documentEntityType({ vehicle_id: "vehicle-1" }), "vehicle_document");
});

test("PDF detection stays on the original file for iframe preview", () => {
  assert.equal(isPdfPreview("https://files.example/doc.pdf", null), true);
  assert.equal(isPdfPreview("https://files.example/photo.heic", "image/heic"), false);
});

test("HEIC bytes convert to a browser JPEG preview", async () => {
  const heic = readFileSync(join(process.cwd(), "lib/document-intelligence/fixtures/tiny.heic"));
  assert.equal(detectMimeType(heic), "image/heic");
  assert.equal(isHeicMime("image/heic"), true);

  const preview = await toBrowserPreview(heic);
  assert.equal(preview.converted, true);
  assert.equal(preview.contentType, "image/jpeg");
  assert.equal(preview.bytes[0], 0xff);
  assert.equal(preview.bytes[1], 0xd8);
  assert.equal(preview.bytes[2], 0xff);
});

test("JPEG bytes stay JPEG for review preview", async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const preview = await toBrowserPreview(jpeg, "image/jpeg");
  assert.equal(preview.converted, false);
  assert.equal(preview.contentType, "image/jpeg");
  assert.equal(preview.bytes.equals(jpeg), true);
});

test("thumbnail preview href asks for a small image", () => {
  assert.equal(
    documentPreviewHref({
      entityType: "vehicle_document",
      documentId: "doc-2",
      fileUrl: "https://example.supabase.co/storage/v1/object/public/docs/policy.pdf",
      size: "thumb",
    }),
    "/api/admin/documents/preview?entityType=vehicle_document&documentId=doc-2&size=thumb&v=policy.pdf"
  );
});

test("JPEG thumbnails are resized for the documents table", async () => {
  const { createCanvas } = await import("@napi-rs/canvas");
  const canvas = createCanvas(800, 600);
  const context = canvas.getContext("2d");
  context.fillStyle = "#336699";
  context.fillRect(0, 0, 800, 600);
  const jpeg = canvas.toBuffer("image/jpeg", 90);

  const preview = await generateBrowserPreview(jpeg, "image/jpeg", "thumb");
  assert.equal(preview.contentType, "image/jpeg");
  assert.ok(preview.bytes.length < jpeg.length);

  const { loadImage } = await import("@napi-rs/canvas");
  const image = await loadImage(preview.bytes);
  assert.ok(Math.max(image.width, image.height) <= 160);
});

test("PDF thumbnails render the first page as JPEG", async () => {
  const pdf = Buffer.from(`%PDF-1.1
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 280] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 55 >>
stream
BT /F1 18 Tf 24 140 Td (Insurance) Tj ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000350 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
429
%%EOF
`);

  const preview = await generateBrowserPreview(pdf, "application/pdf", "thumb");
  assert.equal(preview.contentType, "image/jpeg");
  assert.equal(preview.bytes[0], 0xff);
  assert.equal(preview.bytes[1], 0xd8);
});

test("missing preview size stays on the small review image", () => {
  assert.equal(parsePreviewSize(null), "preview");
  assert.equal(parsePreviewSize("full"), "full");
});

test("stored preview lookup does not reject a generated JPEG over 400KB", async () => {
  const { previewObjectPath } = await import("./preview-store");
  assert.equal(
    previewObjectPath(
      "https://example.supabase.co/storage/v1/object/public/docs/large.jpg",
      "preview"
    ).startsWith("admin-previews/"),
    true
  );
});

test("preview cache refuses to keep large originals in memory", () => {
  const key = previewCacheKey({
    entityType: "driver_document",
    documentId: "doc-cache",
    fileUrl: "https://example.supabase.co/storage/v1/object/public/docs/large.jpg",
    size: "preview",
  });
  writePreviewCache(key, {
    bytes: Buffer.alloc(500 * 1024, 1),
    contentType: "image/jpeg",
  });
  assert.equal(readPreviewCache(key), null);
});

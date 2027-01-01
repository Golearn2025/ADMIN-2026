import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveFraming, resolveOptionalMedia } from "./media";
import { defaultCategories, type AcademyMediaCategoryRecord } from "./media-library/categories";
import { parseStoredMediaUrl, storedMediaUrl } from "./media-library/framing";
import { ABANDON_UPLOAD_MS, createHostedMediaLibrary, DuplicateError, mediaPaths, STALE_UPLOAD_MS, type MediaBackend, type MediaRow, type UploadRow } from "./media-library/hosted";
import type { ProcessedAcademyMedia } from "./media-library/process";
import { ACADEMY_BUCKET_CONFIG, provisionAcademyBucket } from "./media-library/provision";
import { createSupabaseMediaBackend, getHostedMediaLibrary } from "./media-library/supabase-backend";
import { createDemoAcademySnapshot } from "./content/demo-course";
import { toCourseListItem } from "./services/helpers";
import { snapshotFromRows } from "./repository/mapping";

const ORG = randomUUID();
const OTHER = randomUUID();
const ctx = { organizationId: ORG, actorUserId: randomUUID() };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const JPEG2 = Buffer.concat([JPEG, Buffer.from([2])]);

function setup() {
  const cats: AcademyMediaCategoryRecord[] = [];
  const uploads: UploadRow[] = [];
  const media: MediaRow[] = [];
  const objects = new Map<string, Buffer>();
  const fail = { put: 0, putSuffix: "", finalize: 0, lostFinalize: 0 };
  let clock = Date.now();
  const unique = (name: string, id?: string) => {
    if (cats.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) throw new DuplicateError();
  };
  const db: MediaBackend = {
    listCategories: async () => cats.map((c) => ({ ...c })),
    seedCategories: async () => void cats.push(...defaultCategories().map((c) => ({ ...c, id: randomUUID() }))),
    insertCategory: async (_o, name) => { unique(name); const c = { id: randomUUID(), name, isDefault: false, archived: false }; cats.push(c); return c; },
    updateCategory: async (_o, id, patch) => { if (patch.name) unique(patch.name, id); return Object.assign(cats.find((c) => c.id === id)!, patch); },
    listMedia: async (org, ids) => media.filter((m) => m.organization_id === org && (!ids || ids.includes(m.id))).map((m) => ({ ...m })),
    updateMedia: async (_o, id, patch) => void Object.assign(media.find((m) => m.id === id)!, patch),
    updateState: async (_o, id, patch) => void Object.assign(media.find((m) => m.id === id)!, patch),
    findUpload: async (org, by) => { const r = uploads.find((u) => u.organization_id === org && ("id" in by ? u.id === by.id : u.idempotency_key === by.key)); return r ? { ...r } : null; },
    insertUpload: async (row) => { uploads.push({ ...row }); return row; },
    updatePending: async (_o, id, patch) => { const r = uploads.find((u) => u.id === id && u.status === "pending"); if (r) Object.assign(r, patch); return Boolean(r); },
    markCleaned: async (_o, id) => void (uploads.find((u) => u.id === id)!.cleaned_at = "now"),
    listOpenUploads: async (_o, before) => uploads.filter((u) => u.updated_at < before && (u.status === "pending" || (u.status === "abandoned" && !u.cleaned_at))).map((u) => ({ ...u })),
    finalize: async (org, id) => {
      if (fail.finalize-- > 0) throw new Error("db down");
      const u = uploads.find((x) => x.id === id)!;
      if (u.status === "pending") {
        const p = mediaPaths(org, id, u.mime_type);
        assert.ok([p.original, p.display, p.thumb].every((k) => objects.has(k)));
        u.status = "completed";
        media.push({ ...u, storage_key: p.original, display_key: p.display, thumb_key: p.thumb, archived_at: null });
        const old = media.find((m) => m.id === u.replaces_media_id);
        if (old) old.archived_at = "now";
      }
      if (fail.lostFinalize-- > 0) throw new Error("response lost");
    },
    audit: async () => undefined,
    putObject: async (path, bytes) => {
      if (fail.put > 0 && path.endsWith(fail.putSuffix)) { fail.put--; throw new Error("storage down"); }
      if (objects.has(path)) return "exists";
      objects.set(path, bytes);
      return "created";
    },
    listObjects: async (folder) => Array.from(objects.keys()).filter((k) => k.startsWith(folder)).map((k) => k.split("/")[2]),
    getObject: async (path) => objects.get(path)!,
    removeObjects: async (paths) => paths.forEach((p) => objects.delete(p)),
    sign: async (paths, seconds) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}?t=${seconds}`])),
  };
  const process = async (bytes: Buffer): Promise<ProcessedAcademyMedia> => ({ original: bytes, display: Buffer.from("d"), thumb: Buffer.from("t"), width: 800, height: 600, displayMime: "image/jpeg" });
  const lib = createHostedMediaLibrary(db, { process, retryDelayMs: 0, now: () => clock });
  const upload = (extra: Partial<Parameters<typeof lib.upload>[1]> = {}) => lib.upload(ctx, { bytes: JPEG, fileName: "car.jpg", idempotencyKey: randomUUID(), ...extra });
  return { lib, upload, uploads, media, objects, fail, advance: (ms: number) => (clock += ms) };
}

describe("Hosted media library", () => {
  it("creates, renames and archives categories", async () => {
    const { lib, upload } = setup();
    assert.equal((await lib.categories(ORG)).length, 11);
    const c = await lib.createCategory(ctx, "  Night   Events ");
    assert.equal(c.name, "Night Events");
    await assert.rejects(lib.createCategory(ctx, "night events"), /already exists/);
    await assert.rejects(lib.createCategory(ctx, "x"), /2 to 60/);
    const asset = await upload({ category: c.id });
    await lib.updateCategory(ctx, c.id, { name: "Galas" });
    await lib.updateCategory(ctx, c.id, { archived: true });
    assert.equal((await lib.get(ORG, asset.id)).category, "Galas");
    await assert.rejects(upload({ category: c.id }), /archived/);
    const fallback = (await lib.categories(ORG)).find((x) => x.isDefault)!;
    await assert.rejects(lib.updateCategory(ctx, fallback.id, { archived: true }), /default/);
  });

  it("stores three files once per upload key", async () => {
    const { upload, objects, media } = setup();
    const key = randomUUID();
    const a = await upload({ idempotencyKey: key });
    const b = await upload({ idempotencyKey: key });
    assert.equal(a.id, b.id);
    assert.equal(media.length, 1);
    assert.deepEqual(Array.from(objects.keys()).map((k) => k.split("/")[2]), ["original.jpg", "display.jpg", "thumb.jpg"]);
    await assert.rejects(upload({ idempotencyKey: key, bytes: JPEG2 }), /different file/);
    await assert.rejects(upload({ bytes: Buffer.from("nope") }));
  });

  it("retries transient failures and resumes interrupted uploads", async () => {
    const { upload, uploads, fail, media } = setup();
    fail.put = 2;
    fail.lostFinalize = 1;
    await upload();
    assert.equal(media.length, 1);
    const key = randomUUID();
    Object.assign(fail, { put: 3, putSuffix: "thumb.jpg" });
    await assert.rejects(upload({ idempotencyKey: key }), /did not finish/);
    assert.equal(uploads[1].status, "pending");
    assert.equal(uploads[1].last_error, "storage down");
    await upload({ idempotencyKey: key });
    assert.equal(uploads[1].attempts, 2);
    assert.equal(media.length, 2);
  });

  it("never overwrites a different stored original", async () => {
    const { upload, uploads, fail, objects } = setup();
    const key = randomUUID();
    fail.put = 3;
    await assert.rejects(upload({ idempotencyKey: key }));
    const path = mediaPaths(ORG, uploads[0].id, "image/jpeg").original;
    objects.set(path, JPEG2);
    await assert.rejects(upload({ idempotencyKey: key }), /already stored/);
    assert.equal(objects.get(path), JPEG2);
  });

  it("recovers complete uploads and clears abandoned ones", async () => {
    const { lib, upload, uploads, fail, objects, advance } = setup();
    Object.assign(fail, { put: 3, putSuffix: "display.jpg" });
    await assert.rejects(upload());
    const lost = randomUUID();
    Object.assign(fail, { put: 3, putSuffix: "" });
    await assert.rejects(upload({ idempotencyKey: lost }));
    assert.deepEqual(await lib.recover(ORG), { recovered: 0, abandoned: 0, failed: 0 });
    advance(STALE_UPLOAD_MS + 1000);
    assert.deepEqual(await lib.recover(ORG), { recovered: 1, abandoned: 1, failed: 0 });
    await assert.rejects(upload({ idempotencyKey: lost }), /expired/);
    fail.finalize = 100;
    await assert.rejects(upload());
    advance(STALE_UPLOAD_MS + 1000);
    assert.equal((await lib.recover(ORG)).failed, 1);
    advance(ABANDON_UPLOAD_MS);
    assert.equal((await lib.recover(ORG)).abandoned, 1);
    assert.ok(uploads[2].cleaned_at);
    assert.equal(objects.size, 3);
  });

  it("keeps historical media on replacement and protects locked details", async () => {
    const { lib, upload, objects } = setup();
    const a = await upload({ alt: "Car" });
    await assert.rejects(lib.update(ctx, a.id, { alt: "Other" }, true), /published/);
    const fleet = (await lib.categories(ORG)).find((c) => c.name === "Fleet")!;
    assert.equal((await lib.update(ctx, a.id, { alt: "Car", categoryId: fleet.id }, true)).category, "Fleet");
    const b = await upload({ bytes: JPEG2, replaces: a.id });
    assert.notEqual(a.id, b.id);
    assert.equal(b.category, "Fleet");
    assert.equal((await lib.get(ORG, a.id)).status, "archived");
    assert.equal(objects.get(a.originalKey), JPEG);
    assert.ok((await lib.sign(ORG, [a.id], "display")).urls[a.id]);
    assert.equal((await lib.update(ctx, a.id, { status: "ready" }, true)).status, "ready");
  });

  it("signs only for the owning organisation", async () => {
    const { lib, upload } = setup();
    const a = await upload();
    assert.match((await lib.sign(ORG, [a.id], "thumb")).urls[a.id], /thumb\.jpg\?t=300$/);
    assert.deepEqual((await lib.sign(OTHER, [a.id, "bad"], "display")).urls, {});
    await assert.rejects(lib.get(OTHER, a.id), /not found/);
  });
});

describe("Storage provisioning and integration", () => {
  function client(schema: boolean, buckets: any[] = []) {
    const created: any[] = [];
    const c = {
      from: () => ({ select: () => ({ limit: async () => ({ error: schema ? null : { message: "missing" } }) }) }),
      storage: {
        listBuckets: async () => ({ data: buckets, error: null }),
        createBucket: async (id: string, o: any) => { created.push(o); buckets.push({ id, public: o.public, file_size_limit: o.fileSizeLimit, allowed_mime_types: o.allowedMimeTypes }); return { error: null }; },
      },
    } as unknown as SupabaseClient;
    return { c, created };
  }

  it("creates a private bucket only after migration and only when applied", async () => {
    await assert.rejects(provisionAcademyBucket(client(false).c, true), /before creating/);
    const { c, created } = client(true);
    assert.equal((await provisionAcademyBucket(c, false)).status, "would-create");
    assert.equal(created.length, 0);
    assert.equal((await provisionAcademyBucket(c, true)).status, "created");
    assert.equal(created[0].public, false);
    assert.equal((await provisionAcademyBucket(c, true)).status, "ready");
    assert.equal(created.length, 1);
    await assert.rejects(provisionAcademyBucket(client(true, [{ id: "academy-media", public: true }]).c, true), /public/);
  });

  it("uploads without upsert and maps duplicates", async () => {
    let options: any;
    const c = { storage: { from: () => ({ upload: async (_p: string, _b: Buffer, o: any) => { options = o; return { error: { statusCode: "409", message: "The resource already exists" } }; } }) } } as unknown as SupabaseClient;
    assert.equal(await createSupabaseMediaBackend(c).putObject("a", JPEG, "image/jpeg"), "exists");
    assert.equal(options.upsert, false);
  });

  it("stays off by default and keeps SQL consistent with the bucket", async () => {
    delete process.env.ACADEMY_MEDIA_STORAGE;
    assert.equal(await getHostedMediaLibrary(), null);
    const sql = readFileSync("docs/vantage-academy/proposed-sql/004-academy-media-library.sql", "utf8");
    assert.doesNotMatch(sql, /insert\s+into\s+storage\./i);
    assert.ok(sql.includes(String(ACADEMY_BUCKET_CONFIG.fileSizeLimit)));
  });

  it("maps per-use framing and leaves unmigrated rows unchanged", () => {
    const id = randomUUID();
    const empty = { courses: [], modules: [], enrolments: [], progress: [], audit: [] };
    const snap = snapshotFromRows({ ...empty, media: [{ id, storage_key: "k", display_key: "d", focal_x: 10, focal_y: 20 }], versions: [{ id: "v", cover_media_id: id, cover_focal_x: 30, cover_focal_y: 40 }], lessons: [{ id: "l", media_id: id, media_focal_x: 60, media_focal_y: 70 }] });
    assert.equal(snap.versions[0].coverObjectPosition, "30% 40%");
    const view = resolveOptionalMedia(id, snap.media, snap.lessons[0].mediaObjectPosition)!;
    assert.equal(view.objectPosition, "60% 70%");
    assert.deepEqual(parseStoredMediaUrl(view.src), { id, variant: "display" });
    assert.equal(parseStoredMediaUrl(storedMediaUrl(id, "original")), null);
    const old = snapshotFromRows({ ...empty, media: [{ id, storage_key: "k" }], versions: [{ id: "v" }], lessons: [{ id: "l" }] });
    assert.equal("coverObjectPosition" in old.versions[0], false);
    assert.equal(old.media[0].localPublicPath, null);
    assert.equal(resolveFraming(undefined, id, id, "1% 2%"), "1% 2%");
    assert.equal(resolveFraming("500% 2%", id, null), null);
  });
});

it("course list items carry the saved cover and its framing", () => {
  const snapshot = createDemoAcademySnapshot();
  const id = randomUUID();
  snapshot.media.push({ ...snapshot.media[0], id, localPublicPath: storedMediaUrl(id, "display"), webpPublicPath: null });
  for (const v of snapshot.versions) Object.assign(v, { coverMediaId: id, coverObjectPosition: "20% 70%" });
  const { cover } = toCourseListItem(snapshot, snapshot.courses[0]);
  assert.equal(cover?.src, storedMediaUrl(id, "display"));
  assert.equal(cover?.objectPosition, "20% 70%");
  for (const v of snapshot.versions) v.coverMediaId = null;
  assert.equal(toCourseListItem(snapshot, snapshot.courses[0]).cover, null);
});

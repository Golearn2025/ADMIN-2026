/**
 * Hosted Media Library. Storage and database access go through MediaBackend so the
 * upload, retry and recovery rules can be tested without a live project.
 */
import { createHash } from "node:crypto";
import { isUuid } from "../identity";
import { createUuid, nowIso } from "../ids";
import { AcademyServiceError } from "../services/helpers";
import { normaliseCategoryName, type AcademyMediaCategoryRecord } from "./categories";
import { clampFocalPoint } from "./framing";
import { processAcademyMedia, type ProcessedAcademyMedia } from "./process";
import type { AcademyMediaAsset, AcademyMediaVariant } from "./types";
import { validateAcademyMediaUpload } from "./validate";

export const MEDIA_BUCKET = "academy-media";
export const SIGNED_URL_SECONDS = 300;
export const STALE_UPLOAD_MS = 10 * 60 * 1000;
export const ABANDON_UPLOAD_MS = 24 * 60 * 60 * 1000;

export type MediaCtx = { organizationId: string; actorUserId: string | null };

export type UploadRow = {
  id: string;
  organization_id: string;
  idempotency_key: string;
  status: "pending" | "completed" | "abandoned";
  attempts: number;
  last_error: string | null;
  alt: string;
  caption: string;
  category_id: string;
  focal_x: number;
  focal_y: number;
  original_name: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  sha256: string;
  replaces_media_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  cleaned_at: string | null;
};

export type MediaRow = Pick<
  UploadRow,
  "id" | "organization_id" | "alt" | "caption" | "focal_x" | "focal_y" | "original_name" | "mime_type" | "byte_size" | "width" | "height" | "sha256" | "replaces_media_id" | "created_at" | "updated_at"
> & { storage_key: string; display_key: string; thumb_key: string; category_id: string; archived_at: string | null };

export class DuplicateError extends Error {}

export interface MediaBackend {
  listCategories(org: string): Promise<AcademyMediaCategoryRecord[]>;
  seedCategories(org: string): Promise<void>;
  insertCategory(org: string, name: string, actor: string | null): Promise<AcademyMediaCategoryRecord>;
  updateCategory(org: string, id: string, patch: { name?: string; archived?: boolean }): Promise<AcademyMediaCategoryRecord>;
  listMedia(org: string, ids?: string[]): Promise<MediaRow[]>;
  updateMedia(org: string, id: string, patch: Partial<Pick<MediaRow, "alt" | "caption" | "focal_x" | "focal_y">>): Promise<void>;
  updateState(org: string, id: string, patch: { category_id?: string; archived_at?: string | null; archived_by?: string | null }): Promise<void>;
  findUpload(org: string, by: { id: string } | { key: string }): Promise<UploadRow | null>;
  insertUpload(row: UploadRow): Promise<UploadRow>;
  /** Applies only while the upload is still pending. Returns whether it applied. */
  updatePending(org: string, id: string, patch: Partial<Pick<UploadRow, "status" | "attempts" | "last_error">>): Promise<boolean>;
  markCleaned(org: string, id: string): Promise<void>;
  listOpenUploads(org: string, before: string, limit: number): Promise<UploadRow[]>;
  finalize(org: string, id: string): Promise<void>;
  audit(ctx: MediaCtx, action: string, objectId: string): Promise<void>;
  /** Create-only write. */
  putObject(path: string, bytes: Buffer, contentType: string): Promise<"created" | "exists">;
  listObjects(folder: string): Promise<string[]>;
  getObject(path: string): Promise<Buffer>;
  removeObjects(paths: string[]): Promise<void>;
  sign(paths: string[], seconds: number, download?: string): Promise<Record<string, string>>;
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export function mediaPaths(org: string, id: string, mime: string) {
  const folder = `${org}/${id}`;
  return { folder, original: `${folder}/original.${EXT[mime]}`, display: `${folder}/display.jpg`, thumb: `${folder}/thumb.jpg` };
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const round = (value: unknown) => {
  const focal = clampFocalPoint(value);
  return { focal_x: Math.round(focal.x), focal_y: Math.round(focal.y) };
};

export function createHostedMediaLibrary(
  db: MediaBackend,
  options: { process?: typeof processAcademyMedia; retryDelayMs?: number; now?: () => number } = {}
) {
  const process = options.process ?? processAcademyMedia;
  const delay = options.retryDelayMs ?? 300;
  const now = options.now ?? Date.now;

  async function retry<T>(action: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await action();
      } catch (error) {
        if (attempt >= 3 || error instanceof DuplicateError) throw error;
        await new Promise((resolve) => setTimeout(resolve, delay * attempt));
      }
    }
  }

  const audit = (ctx: MediaCtx, action: string, id: string) => db.audit(ctx, action, id).catch(() => undefined);

  async function categories(org: string) {
    const found = await db.listCategories(org);
    if (found.length) return found;
    await db.seedCategories(org);
    return db.listCategories(org);
  }

  function toAsset(row: MediaRow, cats: AcademyMediaCategoryRecord[]): AcademyMediaAsset {
    return {
      id: row.id,
      organizationId: row.organization_id,
      source: "hosted",
      durable: true,
      categoryId: row.category_id,
      category: cats.find((c) => c.id === row.category_id)?.name ?? "",
      alt: row.alt,
      caption: row.caption,
      focalPoint: { x: row.focal_x, y: row.focal_y },
      originalName: row.original_name,
      mimeType: row.mime_type,
      byteSize: row.byte_size,
      width: row.width,
      height: row.height,
      originalKey: row.storage_key,
      displayKey: row.display_key,
      thumbKey: row.thumb_key,
      status: row.archived_at ? "archived" : "ready",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async function getRow(org: string, id: string) {
    const row = isUuid(id) ? (await db.listMedia(org, [id]))[0] : undefined;
    if (!row || row.organization_id !== org) throw new AcademyServiceError("Photograph not found.", 404);
    return row;
  }

  async function get(org: string, id: string) {
    return toAsset(await getRow(org, id), await categories(org));
  }

  function activeCategory(cats: AcademyMediaCategoryRecord[], value: unknown) {
    const found = cats.find((c) => c.id === value || c.name === value);
    if (!found) throw new AcademyServiceError("Choose a category from the list.", 400);
    if (found.archived) throw new AcademyServiceError("This category is archived. Choose another one.", 409);
    return found;
  }

  async function store(path: string, bytes: Buffer, type: string, exact: boolean) {
    const result = await retry(() => db.putObject(path, bytes, type));
    // An earlier attempt may have stored the file. Never overwrite it.
    if (result === "exists" && exact && sha256(await retry(() => db.getObject(path))) !== sha256(bytes)) {
      throw new AcademyServiceError("A different file is already stored for this upload. Please start a new upload.", 409);
    }
  }

  async function complete(row: UploadRow, files: ProcessedAcademyMedia) {
    const paths = mediaPaths(row.organization_id, row.id, row.mime_type);
    try {
      await store(paths.original, files.original, row.mime_type, true);
      await store(paths.display, files.display, "image/jpeg", false);
      await store(paths.thumb, files.thumb, "image/jpeg", false);
      // Finalising is idempotent, so a lost response is safe to retry.
      await retry(() => db.finalize(row.organization_id, row.id));
    } catch (error) {
      if (error instanceof AcademyServiceError) throw error;
      // Leave the upload pending: a retry or recovery finishes it.
      await db.updatePending(row.organization_id, row.id, { last_error: String((error as Error)?.message ?? error).slice(0, 300) }).catch(() => undefined);
      throw new AcademyServiceError("The upload did not finish. Please try again.", 503);
    }
    return get(row.organization_id, row.id);
  }

  async function cleanup(row: UploadRow) {
    const paths = mediaPaths(row.organization_id, row.id, row.mime_type);
    await retry(() => db.removeObjects([paths.original, paths.display, paths.thumb]));
    await db.markCleaned(row.organization_id, row.id);
  }

  async function abandon(row: UploadRow) {
    if (!(await db.updatePending(row.organization_id, row.id, { status: "abandoned" }))) return false;
    await cleanup(row);
    return true;
  }

  return {
    categories,
    get,

    async list(org: string) {
      const [cats, rows] = await Promise.all([categories(org), db.listMedia(org)]);
      return { categories: cats, assets: rows.filter((r) => r.organization_id === org).map((r) => toAsset(r, cats)) };
    },

    async createCategory(ctx: MediaCtx, value: unknown) {
      const name = normaliseCategoryName(value);
      if (!name) throw new AcademyServiceError("Enter a category name of 2 to 60 characters.", 400);
      await categories(ctx.organizationId);
      try {
        const created = await db.insertCategory(ctx.organizationId, name, ctx.actorUserId);
        await audit(ctx, "media.category_create", created.id);
        return created;
      } catch (error) {
        if (error instanceof DuplicateError) throw new AcademyServiceError("A category with this name already exists.", 409);
        throw error;
      }
    },

    async updateCategory(ctx: MediaCtx, id: string, input: { name?: unknown; archived?: unknown }) {
      const current = (await categories(ctx.organizationId)).find((c) => c.id === id);
      if (!current) throw new AcademyServiceError("Category not found.", 404);
      const patch: { name?: string; archived?: boolean } = {};
      if (input.name !== undefined) {
        const name = normaliseCategoryName(input.name);
        if (!name) throw new AcademyServiceError("Enter a category name of 2 to 60 characters.", 400);
        patch.name = name;
      }
      if (typeof input.archived === "boolean") {
        if (input.archived && current.isDefault) throw new AcademyServiceError("The default category cannot be archived.", 409);
        patch.archived = input.archived;
      }
      try {
        const updated = await db.updateCategory(ctx.organizationId, id, patch);
        await audit(ctx, "media.category_update", id);
        return updated;
      } catch (error) {
        if (error instanceof DuplicateError) throw new AcademyServiceError("A category with this name already exists.", 409);
        throw error;
      }
    },

    async upload(
      ctx: MediaCtx,
      input: { bytes: Buffer; fileName: string; idempotencyKey?: string; category?: string; alt?: string; caption?: string; replaces?: string }
    ) {
      const org = ctx.organizationId;
      const valid = validateAcademyMediaUpload({ bytes: input.bytes, fileName: input.fileName });
      if (!valid.ok) throw new AcademyServiceError(valid.error, 400);
      const key = isUuid(input.idempotencyKey) ? input.idempotencyKey : createUuid();
      const hash = sha256(input.bytes);
      const replaces = input.replaces ?? null;

      const resume = (row: UploadRow) => {
        if (row.sha256 !== hash || row.replaces_media_id !== replaces) throw new AcademyServiceError("This upload was started with a different file. Please start again.", 409);
        if (row.status === "abandoned") throw new AcademyServiceError("This upload has expired. Please choose the file again.", 410);
        return row;
      };

      let row = await db.findUpload(org, { key });
      if (row && resume(row).status === "completed") return get(org, row.id);

      const previous = replaces ? await getRow(org, replaces) : null;
      const cats = await categories(org);
      const fallback = cats.find((c) => c.isDefault)!;
      const category = row
        ? null
        : previous
          ? cats.find((c) => c.id === previous.category_id && !c.archived) ?? fallback
          : input.category
            ? activeCategory(cats, input.category)
            : fallback;

      let files: ProcessedAcademyMedia;
      try {
        files = await process(input.bytes, valid.mimeType);
      } catch (error) {
        throw new AcademyServiceError((error as Error).message, 400);
      }

      if (row) {
        await db.updatePending(org, row.id, { attempts: row.attempts + 1 });
      } else {
        const name = clean(input.fileName.replace(/[\u0000-\u001f/\\]/g, "_"), 255) || "photograph";
        const stamp = nowIso();
        try {
          row = await db.insertUpload({
            id: createUuid(),
            organization_id: org,
            idempotency_key: key,
            status: "pending",
            attempts: 1,
            last_error: null,
            alt: previous?.alt ?? (clean(input.alt, 300) || clean(name.replace(/\.[^.]+$/, ""), 300) || "Academy photograph"),
            caption: previous?.caption ?? clean(input.caption, 500),
            category_id: category!.id,
            focal_x: previous?.focal_x ?? 50,
            focal_y: previous?.focal_y ?? 40,
            original_name: name,
            mime_type: valid.mimeType,
            byte_size: input.bytes.length,
            width: files.width,
            height: files.height,
            sha256: hash,
            replaces_media_id: replaces,
            created_by: isUuid(ctx.actorUserId) ? ctx.actorUserId : null,
            created_at: stamp,
            updated_at: stamp,
            cleaned_at: null,
          });
        } catch (error) {
          if (!(error instanceof DuplicateError)) throw error;
          const raced = await db.findUpload(org, { key });
          if (!raced) throw error;
          row = resume(raced);
          if (row.status === "completed") return get(org, row.id);
        }
      }
      return complete(row, files);
    },

    /** Finishes interrupted uploads whose original arrived and clears the rest. */
    async recover(org: string, limit = 5) {
      const result = { recovered: 0, abandoned: 0, failed: 0 };
      const rows = await db.listOpenUploads(org, new Date(now() - STALE_UPLOAD_MS).toISOString(), limit);
      for (const row of rows) {
        try {
          if (row.status === "abandoned") {
            await cleanup(row);
            continue;
          }
          const paths = mediaPaths(org, row.id, row.mime_type);
          const present = await db.listObjects(paths.folder);
          const original = present.includes(paths.original.split("/")[2]) ? await db.getObject(paths.original) : null;
          if (!original || sha256(original) !== row.sha256) {
            if (await abandon(row)) result.abandoned++;
            continue;
          }
          try {
            await complete(row, await process(original, row.mime_type));
            result.recovered++;
          } catch (error) {
            if (now() - Date.parse(row.created_at) > ABANDON_UPLOAD_MS && (await abandon(row))) result.abandoned++;
            else throw error;
          }
        } catch {
          result.failed++;
        }
      }
      return result;
    },

    async update(ctx: MediaCtx, id: string, input: Record<string, unknown>, locked: boolean) {
      const org = ctx.organizationId;
      const row = await getRow(org, id);
      const content: Parameters<MediaBackend["updateMedia"]>[2] = {};
      if (input.alt !== undefined) {
        const alt = clean(input.alt, 300);
        if (!alt) throw new AcademyServiceError("Enter a description.", 400);
        if (alt !== row.alt) content.alt = alt;
      }
      if (input.caption !== undefined && clean(input.caption, 500) !== row.caption) content.caption = clean(input.caption, 500);
      if (input.focalPoint) {
        const focal = round(input.focalPoint);
        if (focal.focal_x !== row.focal_x || focal.focal_y !== row.focal_y) Object.assign(content, focal);
      }
      if (locked && Object.keys(content).length) {
        throw new AcademyServiceError("This photograph is used in a published course. Upload a replacement to change it.", 409);
      }
      const state: Parameters<MediaBackend["updateState"]>[2] = {};
      const wanted = input.categoryId ?? input.category;
      if (wanted !== undefined && wanted !== row.category_id) {
        const cats = await categories(org);
        if (cats.find((c) => c.id === row.category_id)?.name !== wanted) state.category_id = activeCategory(cats, wanted).id;
      }
      if (input.status === "archived" && !row.archived_at) Object.assign(state, { archived_at: nowIso(), archived_by: isUuid(ctx.actorUserId) ? ctx.actorUserId : null });
      if (input.status === "ready" && row.archived_at) Object.assign(state, { archived_at: null, archived_by: null });
      if (Object.keys(content).length) await db.updateMedia(org, id, content);
      if (Object.keys(state).length) await db.updateState(org, id, state);
      if (Object.keys(content).length || Object.keys(state).length) await audit(ctx, "media.update", id);
      return get(org, id);
    },

    async sign(org: string, ids: string[], variant: AcademyMediaVariant) {
      const valid = Array.from(new Set(ids.filter(isUuid))).slice(0, 100);
      const expiresAt = now() + SIGNED_URL_SECONDS * 1000;
      if (!valid.length) return { urls: {} as Record<string, string>, expiresAt };
      const rows = (await db.listMedia(org, valid)).filter((r) => r.organization_id === org);
      const path = (r: MediaRow) => (variant === "original" ? r.storage_key : variant === "thumb" ? r.thumb_key : r.display_key);
      if (!rows.length) return { urls: {} as Record<string, string>, expiresAt };
      const signed = await db.sign(rows.map(path), SIGNED_URL_SECONDS, variant === "original" ? rows[0].original_name : undefined);
      const urls: Record<string, string> = {};
      for (const r of rows) if (signed[path(r)]) urls[r.id] = signed[path(r)];
      return { urls, expiresAt };
    },
  };
}

export type HostedMediaLibrary = ReturnType<typeof createHostedMediaLibrary>;

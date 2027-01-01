import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createUuid, nowIso } from "../ids";
import { defaultCategories, isAcademyMediaCategory, normaliseCategoryName, type AcademyMediaCategory, type AcademyMediaCategoryRecord } from "./categories";
import { AcademyServiceError } from "../services/helpers";
import { statSync } from "node:fs";
import { presentationAssetForOrg, presentationPublicUrl } from "./presentation";
import { processAcademyMedia } from "./process";
import type { AcademyMediaAsset, AcademyMediaCatalog, AcademyMediaFocalPoint } from "./types";
import { clampFocalPoint, validateAcademyMediaUpload } from "./validate";

function mediaRoot() {
  return process.env.ACADEMY_MEDIA_ROOT?.trim() || join(process.cwd(), ".data", "academy-media");
}

function orgDir(organizationId: string) {
  return join(mediaRoot(), organizationId.replace(/[^a-zA-Z0-9_-]/g, "_"));
}

function catalogPath(organizationId: string) {
  return join(orgDir(organizationId), "catalog.json");
}

function assetDir(organizationId: string, mediaId: string) {
  return join(orgDir(organizationId), mediaId);
}

function emptyCatalog(organizationId: string): AcademyMediaCatalog {
  return { version: 1, organizationId, assets: [] };
}

export function readLocalCatalog(organizationId: string): AcademyMediaCatalog {
  const path = catalogPath(organizationId);
  if (!existsSync(path)) return emptyCatalog(organizationId);
  const parsed = JSON.parse(readFileSync(path, "utf8")) as AcademyMediaCatalog;
  return {
    version: 1,
    organizationId,
    assets: Array.isArray(parsed.assets) ? parsed.assets : [],
    ...(parsed.categories ? { categories: parsed.categories } : {}),
  };
}

function writeCatalog(catalog: AcademyMediaCatalog) {
  const path = catalogPath(catalog.organizationId);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(catalog, null, 2));
}

export function listLibraryAssets(organizationId: string, hosted: AcademyMediaAsset[] = []): AcademyMediaAsset[] {
  const local = readLocalCatalog(organizationId).assets;
  const presentation = presentationAssetForOrg(organizationId).map((asset) => {
    const file = join(process.cwd(), "public", presentationPublicUrl(asset, "original") ?? "");
    return { ...asset, byteSize: existsSync(file) ? statSync(file).size : 0 };
  });
  const seen = new Set<string>();
  const merged: AcademyMediaAsset[] = [];
  for (const asset of [...hosted, ...local, ...presentation]) {
    if (seen.has(asset.id)) continue;
    seen.add(asset.id);
    merged.push(asset);
  }
  return merged;
}

export function findLibraryAsset(organizationId: string, mediaId: string, hosted: AcademyMediaAsset[] = []) {
  return listLibraryAssets(organizationId, hosted).find((item) => item.id === mediaId) ?? null;
}

export function localAssetFile(organizationId: string, mediaId: string, variant: "original" | "display" | "thumb") {
  const asset = readLocalCatalog(organizationId).assets.find((item) => item.id === mediaId);
  if (!asset) return null;
  const key = variant === "original" ? asset.originalKey : variant === "display" ? asset.displayKey : asset.thumbKey;
  const path = join(orgDir(organizationId), key);
  if (!existsSync(path)) return null;
  return { path, mimeType: variant === "original" ? asset.mimeType : "image/jpeg", asset };
}

export async function uploadLocalMedia(input: {
  organizationId: string;
  bytes: Buffer;
  fileName: string;
  mimeType?: string | null;
  alt?: string;
  caption?: string;
  category?: string;
}): Promise<AcademyMediaAsset> {
  const validated = validateAcademyMediaUpload({
    bytes: input.bytes,
    fileName: input.fileName,
    hintedMime: input.mimeType,
  });
  if (!validated.ok) throw new Error(validated.error);
  const processed = await processAcademyMedia(input.bytes, validated.mimeType);
  const id = createUuid();
  const stamp = nowIso();
  const folder = assetDir(input.organizationId, id);
  mkdirSync(folder, { recursive: true });
  const originalExt = validated.mimeType === "image/png" ? "png" : validated.mimeType === "image/webp" ? "webp" : validated.mimeType === "image/heic" ? "heic" : "jpg";
  writeFileSync(join(folder, `original.${originalExt}`), processed.original);
  writeFileSync(join(folder, "display.jpg"), processed.display);
  writeFileSync(join(folder, "thumb.jpg"), processed.thumb);
  const asset: AcademyMediaAsset = {
    id,
    organizationId: input.organizationId,
    source: "local",
    durable: false,
    category: localCategoryName(input.organizationId, input.category) ?? defaultLocalCategory(input.organizationId),
    alt: (input.alt ?? "").trim() || input.fileName.replace(/\.[^.]+$/, "") || "Academy photograph",
    caption: (input.caption ?? "").trim(),
    focalPoint: { x: 50, y: 40 },
    originalName: input.fileName,
    mimeType: validated.mimeType,
    byteSize: processed.original.length,
    width: processed.width,
    height: processed.height,
    originalKey: `${id}/original.${originalExt}`,
    displayKey: `${id}/display.jpg`,
    thumbKey: `${id}/thumb.jpg`,
    status: "ready",
    createdAt: stamp,
    updatedAt: stamp,
  };
  const catalog = readLocalCatalog(input.organizationId);
  catalog.assets.unshift(asset);
  writeCatalog(catalog);
  return asset;
}

export async function replaceLocalMedia(input: {
  organizationId: string;
  mediaId: string;
  bytes: Buffer;
  fileName: string;
  mimeType?: string | null;
}): Promise<AcademyMediaAsset> {
  const current = readLocalCatalog(input.organizationId).assets.find((item) => item.id === input.mediaId);
  if (!current) throw new Error("Only uploaded Academy photographs can be replaced here.");
  const validated = validateAcademyMediaUpload({
    bytes: input.bytes,
    fileName: input.fileName,
    hintedMime: input.mimeType,
  });
  if (!validated.ok) throw new Error(validated.error);
  const processed = await processAcademyMedia(input.bytes, validated.mimeType);
  const folder = assetDir(input.organizationId, current.id);
  mkdirSync(folder, { recursive: true });
  const stamp = nowIso().replace(/[:.]/g, "-");
  const previous = join(orgDir(input.organizationId), current.originalKey);
  if (existsSync(previous)) {
    writeFileSync(join(folder, `original-preserved-${stamp}-${current.originalKey.split("/").pop()}`), readFileSync(previous));
  }
  const originalExt = validated.mimeType === "image/png" ? "png" : validated.mimeType === "image/webp" ? "webp" : validated.mimeType === "image/heic" ? "heic" : "jpg";
  writeFileSync(join(folder, `original.${originalExt}`), processed.original);
  writeFileSync(join(folder, "display.jpg"), processed.display);
  writeFileSync(join(folder, "thumb.jpg"), processed.thumb);
  const next: AcademyMediaAsset = {
    ...current,
    originalName: input.fileName,
    mimeType: validated.mimeType,
    byteSize: processed.original.length,
    width: processed.width,
    height: processed.height,
    originalKey: `${current.id}/original.${originalExt}`,
    displayKey: `${current.id}/display.jpg`,
    thumbKey: `${current.id}/thumb.jpg`,
    updatedAt: nowIso(),
  };
  const catalog = readLocalCatalog(input.organizationId);
  catalog.assets = catalog.assets.map((item) => (item.id === current.id ? next : item));
  writeCatalog(catalog);
  return next;
}

export function updateLocalMedia(
  organizationId: string,
  mediaId: string,
  patch: {
    alt?: string;
    caption?: string;
    category?: string;
    focalPoint?: AcademyMediaFocalPoint;
    status?: "ready" | "archived";
  }
): AcademyMediaAsset {
  const catalog = readLocalCatalog(organizationId);
  const current = catalog.assets.find((item) => item.id === mediaId);
  if (!current) throw new Error("Presentation photographs keep their library details in this phase.");
  const next: AcademyMediaAsset = {
    ...current,
    alt: patch.alt !== undefined ? patch.alt.trim() || current.alt : current.alt,
    caption: patch.caption !== undefined ? patch.caption.trim() : current.caption,
    category: localCategoryName(organizationId, patch.category) ?? current.category,
    focalPoint: patch.focalPoint ? clampFocalPoint(patch.focalPoint) : current.focalPoint,
    status: patch.status ?? current.status,
    updatedAt: nowIso(),
  };
  catalog.assets = catalog.assets.map((item) => (item.id === mediaId ? next : item));
  writeCatalog(catalog);
  return next;
}

export function categoryOrGeneral(value: unknown): AcademyMediaCategory {
  return isAcademyMediaCategory(value) ? value : "General";
}

export function listLocalCategories(organizationId: string): AcademyMediaCategoryRecord[] {
  return readLocalCatalog(organizationId).categories ?? defaultCategories();
}

function defaultLocalCategory(organizationId: string) {
  return listLocalCategories(organizationId).find((c) => c.isDefault)?.name ?? "General";
}

function localCategoryName(organizationId: string, value: unknown) {
  return listLocalCategories(organizationId).find((c) => !c.archived && (c.id === value || c.name === value))?.name;
}

export function saveLocalCategory(organizationId: string, id: string | null, input: { name?: unknown; archived?: unknown }) {
  const catalog = readLocalCatalog(organizationId);
  const categories = catalog.categories ?? defaultCategories();
  const current = id ? categories.find((c) => c.id === id) : undefined;
  if (id && !current) throw new AcademyServiceError("Category not found.", 404);
  const name = current && input.name === undefined ? current.name : normaliseCategoryName(input.name);
  if (!name) throw new AcademyServiceError("Enter a category name of 2 to 60 characters.", 400);
  if (categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
    throw new AcademyServiceError("A category with this name already exists.", 409);
  }
  const archived = typeof input.archived === "boolean" ? input.archived : current?.archived ?? false;
  if (archived && current?.isDefault) throw new AcademyServiceError("The default category cannot be archived.", 409);
  const next = { id: current?.id ?? createUuid(), name, isDefault: current?.isDefault ?? false, archived };
  writeCatalog({
    ...catalog,
    categories: current ? categories.map((c) => (c.id === id ? next : c)) : [...categories, next],
    assets: current ? catalog.assets.map((a) => (a.category === current.name ? { ...a, category: name } : a)) : catalog.assets,
  });
  return next;
}

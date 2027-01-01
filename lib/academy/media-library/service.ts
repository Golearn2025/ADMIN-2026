import type { AcademyStoreSnapshot } from "../domain";
import { academyUsesDatabase } from "../runtime";
import { AcademyServiceError } from "../services/helpers";
import { ACADEMY_MEDIA_MAX_BYTES } from "./framing";
import type { HostedMediaLibrary, MediaCtx } from "./hosted";
import { isMediaLocked, toLibraryItem, usageForMedia } from "./usage";
import type { AcademyMediaAsset } from "./types";

export function hostedItem(asset: AcademyMediaAsset, snapshot: AcademyStoreSnapshot) {
  return toLibraryItem({ ...asset, locked: isMediaLocked(snapshot, asset.id) }, usageForMedia(snapshot, asset.id));
}

/** Once the hosted library is on, or the flag is set on a database, never fall back to local disk. */
export function assertLocalWritesAllowed() {
  if (academyUsesDatabase() && process.env.ACADEMY_MEDIA_STORAGE === "1") {
    throw new AcademyServiceError("Photograph storage is temporarily unavailable. Please try again shortly.", 503);
  }
}

export async function readUploadForm(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > ACADEMY_MEDIA_MAX_BYTES + 65536) {
    throw new AcademyServiceError("Photographs must be 10 MB or smaller.", 400);
  }
  const form = await request.formData().catch(() => null);
  if (!form) throw new AcademyServiceError("The upload was interrupted. Please try again.", 400);
  return form;
}

export async function hostedUpload(library: HostedMediaLibrary, ctx: MediaCtx, form: FormData, replaces?: string) {
  const files = [...form.getAll("file"), ...form.getAll("files")].filter((f): f is File => f instanceof File);
  if (files.length !== 1) throw new AcademyServiceError("Upload one photograph at a time.", 400);
  const text = (key: string) => String(form.get(key) ?? "");
  return library.upload(ctx, {
    bytes: Buffer.from(await files[0].arrayBuffer()),
    fileName: files[0].name,
    idempotencyKey: text("uploadKey"),
    category: text("category"),
    alt: text("alt"),
    caption: text("caption"),
    replaces,
  });
}

const lastRecovery = new Map<string, number>();

export async function recoverOccasionally(library: HostedMediaLibrary, org: string) {
  if (process.env.ADMIN_READ_ONLY === "1" || Date.now() - (lastRecovery.get(org) ?? 0) < 5 * 60_000) return;
  lastRecovery.set(org, Date.now());
  await library.recover(org, 3).catch(() => undefined);
}

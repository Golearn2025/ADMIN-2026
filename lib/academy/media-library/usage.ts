import { academyUsesDatabase, academyCommandContext, getAcademyCommandRepository } from "../runtime";
import { getAcademyRepository } from "../repository";
import { isUuid } from "../identity";
import { PLACEHOLDER_MEDIA_ID } from "../media";
import type { AcademyStoreSnapshot } from "../domain";
import type { AcademyMediaAsset, AcademyMediaListItem, AcademyMediaUsage } from "./types";
import { objectPositionFromFocal } from "./validate";
import { presentationPublicUrl } from "./presentation";
import { readLocalCatalog } from "./store";
import { storedMediaUrl } from "./framing";

async function readSnapshot(organizationId: string, actorUserId: string | null): Promise<AcademyStoreSnapshot> {
  if (academyUsesDatabase()) {
    const repo = getAcademyCommandRepository();
    return repo.readSnapshot(academyCommandContext(organizationId, actorUserId));
  }
  return getAcademyRepository().read();
}

export function hostedAssetsFromSnapshot(snapshot: AcademyStoreSnapshot, organizationId: string): AcademyMediaAsset[] {
  const localIds = new Set(readLocalCatalog(organizationId).assets.map((item) => item.id));
  return snapshot.media
    .filter((item) => item.organizationId === organizationId)
    .filter((item) => isUuid(item.id))
    .filter((item) => item.id !== PLACEHOLDER_MEDIA_ID)
    .filter((item) => !item.id.startsWith("presentation-"))
    .filter((item) => !localIds.has(item.id))
    .map((item) => ({
      id: item.id,
      organizationId: item.organizationId,
      source: "hosted" as const,
      durable: true,
      category: "General" as const,
      alt: item.alt,
      caption: "",
      focalPoint: { x: 50, y: 40 },
      originalName: item.key,
      mimeType: "image/jpeg",
      byteSize: 0,
      width: 0,
      height: 0,
      originalKey: item.key,
      displayKey: item.key,
      thumbKey: item.key,
      status: "ready" as const,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
}

export function usageForMedia(snapshot: AcademyStoreSnapshot, mediaId: string): AcademyMediaUsage {
  const courseCovers = snapshot.versions
    .filter((version) => version.coverMediaId === mediaId)
    .map((version) => {
      const course = snapshot.courses.find((item) => item.id === version.courseId);
      return { courseId: version.courseId, title: version.title || course?.code || "Course" };
    });
  const lessons = snapshot.lessons
    .filter((lesson) => lesson.mediaId === mediaId)
    .map((lesson) => {
      const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
      return {
        lessonId: lesson.id,
        title: lesson.title,
        courseId: version?.courseId ?? "",
      };
    });
  return { courseCovers, lessons };
}

function fileUrl(mediaId: string, variant: "original" | "display" | "thumb", version = "") {
  const suffix = version ? `&v=${encodeURIComponent(version)}` : "";
  return `/api/admin/academy/media/${encodeURIComponent(mediaId)}/file?variant=${variant}${suffix}`;
}

export function isMediaLocked(snapshot: AcademyStoreSnapshot, mediaId: string) {
  const frozen = new Set(snapshot.versions.filter((v) => v.status !== "draft").map((v) => v.id));
  return (
    snapshot.versions.some((v) => frozen.has(v.id) && v.coverMediaId === mediaId) ||
    snapshot.lessons.some((l) => frozen.has(l.courseVersionId) && l.mediaId === mediaId)
  );
}

export function toLibraryItem(asset: AcademyMediaAsset, usage: AcademyMediaUsage): AcademyMediaListItem {
  if (asset.source === "hosted" && asset.categoryId) {
    return {
      ...asset,
      thumbUrl: storedMediaUrl(asset.id, "thumb"),
      displayUrl: storedMediaUrl(asset.id, "display"),
      originalUrl: storedMediaUrl(asset.id, "original"),
      objectPosition: objectPositionFromFocal(asset.focalPoint),
      usage,
    };
  }
  const presentationThumb = asset.source === "presentation" ? presentationPublicUrl(asset, "thumb") : null;
  const presentationDisplay = asset.source === "presentation" ? presentationPublicUrl(asset, "display") : null;
  const presentationOriginal = asset.source === "presentation" ? presentationPublicUrl(asset, "original") : null;
  const durable =
    asset.source === "hosted" || (asset.source === "local" && !academyUsesDatabase());
  return {
    ...asset,
    durable,
    thumbUrl: presentationThumb ?? fileUrl(asset.id, "thumb", asset.updatedAt),
    displayUrl: presentationDisplay ?? fileUrl(asset.id, "display", asset.updatedAt),
    originalUrl: presentationOriginal ?? fileUrl(asset.id, "original", asset.updatedAt),
    objectPosition: objectPositionFromFocal(asset.focalPoint),
    usage,
  };
}

export { readSnapshot as readMediaSnapshot };

export async function loadMediaLibraryContext(organizationId: string, actorUserId: string | null) {
  const snapshot = await readSnapshot(organizationId, actorUserId);
  return {
    snapshot,
    hosted: hostedAssetsFromSnapshot(snapshot, organizationId),
  };
}

/** Fixture mode only: keep the in-memory catalogue in step with local uploads. */
export function syncLocalMediaToFixtures(asset: AcademyMediaAsset) {
  if (academyUsesDatabase()) return;
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const record = {
    id: asset.id,
    organizationId: asset.organizationId,
    key: asset.originalKey,
    kind: "image" as const,
    alt: asset.alt,
    localPublicPath: fileUrl(asset.id, "display", asset.updatedAt),
    webpPublicPath: null,
    replaceable: true as const,
    objectPosition: objectPositionFromFocal(asset.focalPoint),
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  };
  const index = snapshot.media.findIndex((item) => item.id === asset.id);
  if (index >= 0) snapshot.media[index] = record;
  else snapshot.media.push(record);
  repo.write(snapshot);
}

import { academyUsesDatabase, academyCommandContext, getAcademyCommandRepository } from "../runtime";
import { getAcademyRepository } from "../repository";
import { isUuid } from "../identity";
import { PLACEHOLDER_MEDIA_ID } from "../media";
import type { AcademyStoreSnapshot } from "../domain";
import type { AcademyMediaAsset, AcademyMediaListItem, AcademyMediaUsage } from "./types";
import { objectPositionFromFocal } from "./validate";
import { presentationPublicUrl } from "./presentation";
import { readLocalCatalog } from "./store";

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

function fileUrl(mediaId: string, variant: "original" | "display" | "thumb") {
  return `/api/admin/academy/media/${encodeURIComponent(mediaId)}/file?variant=${variant}`;
}

export function toLibraryItem(asset: AcademyMediaAsset, usage: AcademyMediaUsage): AcademyMediaListItem {
  const presentationThumb = asset.source === "presentation" ? presentationPublicUrl(asset, "thumb") : null;
  const presentationDisplay = asset.source === "presentation" ? presentationPublicUrl(asset, "display") : null;
  const presentationOriginal = asset.source === "presentation" ? presentationPublicUrl(asset, "original") : null;
  const durable =
    asset.source === "hosted" || (asset.source === "local" && !academyUsesDatabase());
  return {
    ...asset,
    durable,
    thumbUrl: presentationThumb ?? fileUrl(asset.id, "thumb"),
    displayUrl: presentationDisplay ?? fileUrl(asset.id, "display"),
    originalUrl: presentationOriginal ?? fileUrl(asset.id, "original"),
    objectPosition: objectPositionFromFocal(asset.focalPoint),
    usage,
  };
}

export async function loadMediaLibraryContext(organizationId: string, actorUserId: string | null) {
  const snapshot = await readSnapshot(organizationId, actorUserId);
  return {
    snapshot,
    hosted: hostedAssetsFromSnapshot(snapshot, organizationId),
  };
}

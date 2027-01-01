import type { AcademyMediaCategory } from "./categories";

export type AcademyMediaSource = "presentation" | "local" | "hosted";
export type AcademyMediaStatus = "ready" | "archived";
export type AcademyMediaVariant = "original" | "display" | "thumb";

export type AcademyMediaFocalPoint = {
  x: number;
  y: number;
};

export type AcademyMediaAsset = {
  id: string;
  organizationId: string;
  source: AcademyMediaSource;
  durable: boolean;
  category: AcademyMediaCategory;
  alt: string;
  caption: string;
  focalPoint: AcademyMediaFocalPoint;
  originalName: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  originalKey: string;
  displayKey: string;
  thumbKey: string;
  status: AcademyMediaStatus;
  createdAt: string;
  updatedAt: string;
};

export type AcademyMediaUsage = {
  courseCovers: Array<{ courseId: string; title: string }>;
  lessons: Array<{ lessonId: string; title: string; courseId: string }>;
};

export type AcademyMediaListItem = AcademyMediaAsset & {
  thumbUrl: string;
  displayUrl: string;
  originalUrl: string;
  objectPosition: string;
  usage: AcademyMediaUsage;
};

export type AcademyMediaCatalog = {
  version: 1;
  organizationId: string;
  assets: AcademyMediaAsset[];
};

import { isOcrSupportedDocumentType, isStructuredDocumentType } from "./field-catalog";
import { isVehiclePhotographType } from "./photo-slots";

const PHOTO_TYPES = new Set(["profile_photo"]);

export function shouldEnqueueOcrForUpload(input: {
  fileUrl: string | null | undefined;
  documentType: string | null | undefined;
}): boolean {
  if (!input.fileUrl || !String(input.fileUrl).trim()) return false;
  const documentType = input.documentType || "";
  if (!documentType) return false;
  if (PHOTO_TYPES.has(documentType) || isVehiclePhotographType(documentType)) return false;
  return isStructuredDocumentType(documentType) || isOcrSupportedDocumentType(documentType);
}

export function emptyAccountMustNotOcr(documentCount: number): boolean {
  return documentCount <= 0;
}

import { isVehiclePhotographType } from "./photo-slots";

export const MAX_DOCUMENT_BYTES = 12 * 1024 * 1024;
export const MIN_PHOTO_EDGE_PX = 640;
export const MIN_DOCUMENT_EDGE_PX = 480;

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/heic",
  "image/heif",
]);

const HEIC_MIME = new Set(["image/heic", "image/heif"]);

export type UploadValidationInput = {
  fileName: string;
  mimeType: string | null | undefined;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  pageCount?: number | null;
  documentType?: string | null;
  heicConversionVerified: boolean;
};

export type UploadValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  normalizedMime: string | null;
};

function extensionOf(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "";
}

export function normalizeUploadMime(fileName: string, mimeType: string | null | undefined): string | null {
  const mime = (mimeType || "").toLowerCase().trim();
  if (mime === "image/jpg") return "image/jpeg";
  if (ALLOWED_MIME.has(mime)) return mime === "image/heif" ? "image/heic" : mime;
  const ext = extensionOf(fileName);
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "heic" || ext === "heif") return "image/heic";
  return mime || null;
}

export function validateUploadContent(input: UploadValidationInput): UploadValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalizedMime = normalizeUploadMime(input.fileName, input.mimeType);

  if (input.sizeBytes <= 0) errors.push("The selected file is empty.");
  if (input.sizeBytes > MAX_DOCUMENT_BYTES) {
    errors.push("File is too large (max 12MB).");
  }

  if (!normalizedMime || (!ALLOWED_MIME.has(normalizedMime) && normalizedMime !== "image/heic")) {
    errors.push("Unsupported file type. Use PDF, JPG, JPEG or PNG.");
  }

  if (normalizedMime && HEIC_MIME.has(normalizedMime) && !input.heicConversionVerified) {
    errors.push("HEIC/HEIF is not accepted until conversion is verified. Use PDF, JPG, JPEG or PNG.");
  }

  const isPhoto = Boolean(input.documentType && isVehiclePhotographType(input.documentType));
  const minEdge = isPhoto || input.documentType === "profile_photo" ? MIN_PHOTO_EDGE_PX : MIN_DOCUMENT_EDGE_PX;

  if (normalizedMime && normalizedMime.startsWith("image/") && input.width && input.height) {
    const shortest = Math.min(input.width, input.height);
    if (shortest < minEdge) {
      errors.push(`Image is too small. Use at least ${minEdge}px on the shortest side.`);
    }
    if (input.documentType && !isPhoto && input.documentType !== "profile_photo" && input.width > input.height * 1.35) {
      warnings.push("The image looks landscape. Rotate it so the document is upright before upload.");
    }
  }

  if (normalizedMime === "application/pdf") {
    if (input.pageCount === 0) errors.push("The PDF has no readable pages.");
    if (input.documentType === "v5c_logbook" && (input.pageCount ?? 0) === 1) {
      warnings.push("V5C may need both required sections. Upload a multi-page PDF or a photo that shows both sections.");
    }
    if ((input.pageCount ?? 0) > 1) {
      warnings.push(`Multi-page PDF accepted (${input.pageCount} pages).`);
    }
  }

  return { ok: errors.length === 0, errors, warnings, normalizedMime };
}

import { isOcrSupportedDocumentType } from "../field-catalog";
import { rapidOcrProvider } from "./rapidocr-provider";

export type OcrInput = {
  bytes: Buffer;
  mimeType: string;
  documentType: string;
  filePath?: string;
};

export type OcrPageEvidence = {
  page: number;
  status: "EXTRACTED" | "UNREADABLE" | "PROCESSING_ERROR" | "NOT_PRESENT";
  textLength: number;
  confidence: number | null;
  blank: boolean;
  flags: string[];
  error: string | null;
};

export type OcrResult = {
  providerId: string;
  text: string;
  confidence: number | null;
  skipped: boolean;
  reason: string | null;
  pages?: OcrPageEvidence[];
  pageCount?: number;
  qualityFlags?: string[];
};

export interface OcrProvider {
  id: string;
  supports(documentType: string, mimeType: string): boolean;
  recognize(input: OcrInput): Promise<OcrResult>;
}

export function assertOcrDocumentAllowed(documentType: string): void {
  if (!isOcrSupportedDocumentType(documentType)) {
    throw new Error(`OCR is not allowed for document type ${documentType}`);
  }
}

export function createOcrProvider(): OcrProvider {
  if (process.env.DOCUMENT_OCR_DISABLED === "1") return disabledOcrProvider;
  return rapidOcrProvider;
}

export const disabledOcrProvider: OcrProvider = {
  id: "disabled",
  supports(documentType: string) {
    return isOcrSupportedDocumentType(documentType);
  },
  async recognize(input) {
    assertOcrDocumentAllowed(input.documentType);
    return {
      providerId: "disabled",
      text: "",
      confidence: null,
      skipped: true,
      reason: "OCR is disabled.",
    };
  },
};

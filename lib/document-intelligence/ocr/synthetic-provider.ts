import { isOcrSupportedDocumentType } from "../field-catalog";
import { assertOcrDocumentAllowed, type OcrProvider } from "./provider";

/** Test-only provider. Reads UTF-8 synthetic text. Never used for real uploads. */
export const syntheticOcrProvider: OcrProvider = {
  id: "synthetic",
  supports(documentType: string, mimeType: string) {
    return isOcrSupportedDocumentType(documentType) && mimeType.startsWith("text/");
  },
  async recognize(input) {
    assertOcrDocumentAllowed(input.documentType);
    return {
      providerId: "synthetic",
      text: input.bytes.toString("utf8"),
      confidence: 1,
      skipped: false,
      reason: null,
    };
  },
};

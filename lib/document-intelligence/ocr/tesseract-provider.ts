import { isOcrSupportedDocumentType } from "../field-catalog";
import { assertOcrDocumentAllowed, type OcrProvider, type OcrResult } from "./provider";
import { detectMimeType, extractPdfText, isImageMime, renderPdfPages } from "./read-document";
import { ensureEnglishTessdata, getTessdataDir } from "./tessdata";

async function recognizeImage(bytes: Buffer): Promise<{ text: string; confidence: number | null }> {
  const { createWorker } = await import("tesseract.js");
  await ensureEnglishTessdata();
  const worker = await createWorker("eng", 1, {
    langPath: getTessdataDir(),
    cachePath: getTessdataDir(),
    gzip: false,
    logger: () => undefined,
  });
  try {
    const result = await worker.recognize(bytes);
    return {
      text: result.data.text || "",
      confidence:
        typeof result.data.confidence === "number" ? result.data.confidence / 100 : null,
    };
  } finally {
    await worker.terminate();
  }
}

export const tesseractOcrProvider: OcrProvider = {
  id: "tesseract.js",
  supports(documentType: string, mimeType: string) {
    return (
      isOcrSupportedDocumentType(documentType) &&
      (isImageMime(mimeType) || mimeType === "application/pdf")
    );
  },
  async recognize(input): Promise<OcrResult> {
    assertOcrDocumentAllowed(input.documentType);
    const mimeType = detectMimeType(input.bytes, input.mimeType);

    if (mimeType === "application/pdf") {
      const nativeText = await extractPdfText(input.bytes);
      if (nativeText.replace(/\s+/g, " ").length >= 40) {
        return {
          providerId: "tesseract.js",
          text: nativeText,
          confidence: 1,
          skipped: false,
          reason: null,
        };
      }

      const pages = await renderPdfPages(input.bytes, 2);
      const texts: string[] = [];
      const scores: number[] = [];
      for (const page of pages) {
        const recognized = await recognizeImage(page);
        if (recognized.text.trim()) texts.push(recognized.text);
        if (recognized.confidence != null) scores.push(recognized.confidence);
      }
      return {
        providerId: "tesseract.js",
        text: texts.join("\n"),
        confidence: scores.length
          ? scores.reduce((sum, value) => sum + value, 0) / scores.length
          : null,
        skipped: false,
        reason: null,
      };
    }

    if (!isImageMime(mimeType)) {
      return {
        providerId: "tesseract.js",
        text: "",
        confidence: null,
        skipped: true,
        reason: "This file type cannot be read by OCR",
      };
    }

    const recognized = await recognizeImage(input.bytes);
    return {
      providerId: "tesseract.js",
      text: recognized.text,
      confidence: recognized.confidence,
      skipped: false,
      reason: null,
    };
  },
};

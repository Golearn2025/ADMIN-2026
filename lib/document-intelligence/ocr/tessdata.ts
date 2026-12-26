import { mkdir, access, writeFile } from "node:fs/promises";
import { join } from "node:path";

const TESSDATA_DIR = join(process.cwd(), ".cache", "tessdata");
const ENG_FILE = join(TESSDATA_DIR, "eng.traineddata");
const TESSDATA_URL =
  "https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata";

export function getTessdataDir() {
  return TESSDATA_DIR;
}

export async function ensureEnglishTessdata() {
  try {
    await access(ENG_FILE);
    return TESSDATA_DIR;
  } catch {
    // Download the open-source language model only. Document bytes stay on this server.
  }

  await mkdir(TESSDATA_DIR, { recursive: true });
  const response = await fetch(TESSDATA_URL);
  if (!response.ok) {
    throw new Error("OCR language data could not be prepared");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1000) {
    throw new Error("OCR language data could not be prepared");
  }
  await writeFile(ENG_FILE, bytes);
  return TESSDATA_DIR;
}

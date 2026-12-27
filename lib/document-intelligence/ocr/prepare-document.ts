import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import convert from "heic-convert";
import { detectMimeType, isImageMime } from "./read-document";

export type PreparedImage = {
  bytes: Buffer;
  mimeType: "image/jpeg";
  width: number | null;
  height: number | null;
  flags: string[];
  convertedFrom: string;
};

function pythonPath() {
  if (process.env.RAPIDOCR_PYTHON) return process.env.RAPIDOCR_PYTHON;
  const local = join(process.cwd(), ".cache/ocr-venv/bin/python");
  if (existsSync(local)) return local;
  return "python3";
}

function isHeicMime(mimeType: string) {
  const mime = mimeType.toLowerCase();
  return mime === "image/heic" || mime === "image/heif";
}

async function convertWithPython(inputPath: string, outputPath: string) {
  const script = join(process.cwd(), "scripts/prepare-ocr-image.py");
  const stdout = await new Promise<string>((resolve, reject) => {
    const child = spawn(pythonPath(), [script, inputPath, outputPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk) => out.push(Buffer.from(chunk)));
    child.stderr.on("data", (chunk) => err.push(Buffer.from(chunk)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(out).toString("utf8"));
        return;
      }
      reject(new Error(Buffer.concat(err).toString("utf8") || "OCR image prepare failed"));
    });
  });
  return JSON.parse(stdout) as {
    width: number;
    height: number;
    flags: string[];
  };
}

export async function prepareImageForOcr(input: {
  bytes: Buffer;
  mimeType?: string | null;
  filePath?: string;
}): Promise<PreparedImage> {
  const mimeType = detectMimeType(input.bytes, input.mimeType);
  if (!isImageMime(mimeType) && !isHeicMime(mimeType)) {
    throw new Error(`OCR cannot prepare file type ${mimeType}`);
  }

  const dir = await mkdtemp(join(tmpdir(), "vl-ocr-prep-"));
  const sourcePath = input.filePath || join(dir, "source.bin");
  const outputPath = join(dir, "prepared.jpg");
  try {
    if (!input.filePath) await writeFile(sourcePath, input.bytes);
    try {
      const quality = await convertWithPython(sourcePath, outputPath);
      return {
        bytes: await readFile(outputPath),
        mimeType: "image/jpeg",
        width: quality.width,
        height: quality.height,
        flags: quality.flags || [],
        convertedFrom: mimeType,
      };
    } catch (pythonError) {
      if (!isHeicMime(mimeType)) throw pythonError;
      const converted = Buffer.from(
        await convert({
          buffer: input.bytes,
          format: "JPEG",
          quality: 0.9,
        })
      );
      await writeFile(outputPath, converted);
      const orientedPath = join(dir, "prepared-oriented.jpg");
      const quality = await convertWithPython(outputPath, orientedPath);
      return {
        bytes: await readFile(orientedPath),
        mimeType: "image/jpeg",
        width: quality.width,
        height: quality.height,
        flags: quality.flags || [],
        convertedFrom: mimeType,
      };
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

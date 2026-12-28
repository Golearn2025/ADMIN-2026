import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { downloadDocumentToFile } from "../lib/document-intelligence/ocr/download-document";
import { detectMimeType } from "../lib/document-intelligence/ocr/read-document";
import { readInventory, readResults } from "../lib/document-intelligence/shadow/store";

function loadEnv(filePath: string) {
  const text = readFileSync(filePath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnv(join(process.cwd(), ".env.local"));
  const [inventory, results] = await Promise.all([readInventory(), readResults()]);
  const inventoryById = new Map(inventory.map((row) => [row.documentId, row]));
  const empty = results.filter((row) => !(row.ocrText || "").trim());
  for (const row of empty) {
    const source = inventoryById.get(row.documentId);
    if (!source) {
      console.log(JSON.stringify({ type: row.expectedDocumentType, missingInventory: true }));
      continue;
    }
    const dir = await mkdtemp(join(tmpdir(), "vl-empty-"));
    const filePath = join(dir, "document.bin");
    try {
      const size = await downloadDocumentToFile(source.fileUrl, filePath);
      const bytes = await readFile(filePath);
      const mime = detectMimeType(bytes, source.mimeType);
      console.log(
        JSON.stringify({
          type: row.expectedDocumentType,
          declaredMime: source.mimeType,
          detectedMime: mime,
          bytes: size,
          jpeg: bytes[0] === 0xff && bytes[1] === 0xd8,
          png: bytes[0] === 0x89 && bytes[1] === 0x50,
          pdf: bytes.slice(0, 4).toString() === "%PDF",
        })
      );
    } catch (error) {
      console.log(
        JSON.stringify({
          type: row.expectedDocumentType,
          downloadError: error instanceof Error ? error.message : "download failed",
        })
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "inspect failed");
  process.exitCode = 1;
});

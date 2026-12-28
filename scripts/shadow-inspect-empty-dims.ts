import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { downloadDocumentToFile } from "../lib/document-intelligence/ocr/download-document";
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
  const seen = new Set<string>();
  for (const row of empty) {
    const source = inventoryById.get(row.documentId);
    if (!source) continue;
    const dir = await mkdtemp(join(tmpdir(), "vl-dims-"));
    const filePath = join(dir, "document.bin");
    try {
      await downloadDocumentToFile(source.fileUrl, filePath);
      const bytes = await readFile(filePath);
      const image = await loadImage(bytes);
      const canvas = createCanvas(Math.min(image.width, 64), Math.min(image.height, 64));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let dark = 0;
      let light = 0;
      for (let i = 0; i < data.length; i += 4) {
        const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (v < 40) dark += 1;
        if (v > 220) light += 1;
      }
      const pixels = canvas.width * canvas.height;
      console.log(
        JSON.stringify({
          type: row.expectedDocumentType,
          width: image.width,
          height: image.height,
          mostlyDark: dark / pixels > 0.9,
          mostlyLight: light / pixels > 0.9,
        })
      );
      seen.add(row.documentId);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "inspect dims failed");
  process.exitCode = 1;
});

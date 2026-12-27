import "./pdfjs-node-polyfill.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { renderPageAsImage } from "unpdf";

const requestedWidth = Number(process.argv[2] || 160);
const page = Math.max(1, Number(process.argv[3] || 1));
const inputPath = process.argv[4];
const outputPath = process.argv[5];
const MAX_CANVAS_PIXELS = 16_777_216;

async function readInput() {
  if (inputPath) return readFile(inputPath);
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function render(bytes, width) {
  return renderPageAsImage(Uint8Array.from(bytes), page, {
    canvasImport: () => import("@napi-rs/canvas"),
    width,
    format: "jpeg",
    quality: width <= 160 ? 0.72 : 0.82,
    maxCanvasPixels: MAX_CANVAS_PIXELS,
  });
}

const bytes = await readInput();
const widths = [...new Set([requestedWidth, 1400, 1000, 800, 600].filter((value) => value > 0))];
let lastError = null;
let image = null;
for (const width of widths) {
  try {
    image = await render(bytes, width);
    lastError = null;
    break;
  } catch (error) {
    lastError = error;
  }
}
if (!image) {
  throw lastError || new Error("PDF page render failed");
}

const jpeg = Buffer.from(image);
if (outputPath) await writeFile(outputPath, jpeg);
else process.stdout.write(jpeg);

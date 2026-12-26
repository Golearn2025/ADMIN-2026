import { readFile, writeFile } from "node:fs/promises";
import { renderPageAsImage } from "unpdf";

function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

ensureIterator();

const width = Number(process.argv[2] || 160);
const page = Math.max(1, Number(process.argv[3] || 1));
const inputPath = process.argv[4];
const outputPath = process.argv[5];

async function readInput() {
  if (inputPath) return readFile(inputPath);
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const bytes = await readInput();

const image = await renderPageAsImage(Uint8Array.from(bytes), page, {
  canvasImport: () => import("@napi-rs/canvas"),
  width,
  format: "jpeg",
  quality: width <= 160 ? 0.72 : 0.82,
});

const jpeg = Buffer.from(image);
if (outputPath) await writeFile(outputPath, jpeg);
else process.stdout.write(jpeg);

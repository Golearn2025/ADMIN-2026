import { readFile, writeFile } from "node:fs/promises";
import { extractText } from "unpdf";

function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

ensureIterator();

const inputPath = process.argv[2];
const outputPath = process.argv[3];
if (!inputPath || !outputPath) {
  throw new Error("PDF text extract requires input and output paths");
}

const bytes = await readFile(inputPath);
const result = await extractText(Uint8Array.from(bytes), { mergePages: true });
const text = typeof result.text === "string" ? result.text.trim() : "";
await writeFile(outputPath, text, "utf8");

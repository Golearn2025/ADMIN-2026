import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { classifyEmptyShadowResults } from "../lib/document-intelligence/empty-ocr-classification";
import type { ShadowDocumentResult } from "../lib/document-intelligence/shadow/types";

const resultsPath = join(process.cwd(), ".data/ocr-shadow/results.jsonl");
const lines = readFileSync(resultsPath, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean);
const results = lines.map((line) => JSON.parse(line) as ShadowDocumentResult);
const classification = classifyEmptyShadowResults(results);
const sanitized = {
  processed: results.length,
  emptyCount: classification.emptyCount,
  byClass: classification.byClass,
  byKind: classification.byKind,
  byType: classification.byType,
  rescanned: false,
  replacementRequested: false,
  convertOptionalToMandatory: false,
};
const outDir = join(process.cwd(), ".data/ocr-shadow");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "empty-ocr-classification.json"), JSON.stringify({ ...sanitized, rows: classification.rows }, null, 2));
console.log(JSON.stringify(sanitized, null, 2));

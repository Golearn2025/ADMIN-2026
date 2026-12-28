import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { CorrectionRecord, ShadowDocumentResult, ShadowInventoryRow, ShadowReviewDecision } from "./types";

export const SHADOW_DIR = join(process.cwd(), ".data", "ocr-shadow");

export function shadowPath(...parts: string[]) {
  return join(SHADOW_DIR, ...parts);
}

export async function ensureShadowDir() {
  await mkdir(SHADOW_DIR, { recursive: true });
}

export async function writeInventory(rows: ShadowInventoryRow[]) {
  await ensureShadowDir();
  await writeFile(shadowPath("inventory.json"), JSON.stringify(rows), "utf8");
}

export async function readInventory(): Promise<ShadowInventoryRow[]> {
  if (!existsSync(shadowPath("inventory.json"))) return [];
  return JSON.parse(await readFile(shadowPath("inventory.json"), "utf8")) as ShadowInventoryRow[];
}

export async function appendResult(result: ShadowDocumentResult) {
  await ensureShadowDir();
  await appendFile(shadowPath("results.jsonl"), `${JSON.stringify(result)}\n`, "utf8");
}

export async function readResults(): Promise<ShadowDocumentResult[]> {
  if (!existsSync(shadowPath("results.jsonl"))) return [];
  const text = await readFile(shadowPath("results.jsonl"), "utf8");
  const latest = new Map<string, ShadowDocumentResult>();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as ShadowDocumentResult;
    latest.set(row.documentId, row);
  }
  return [...latest.values()];
}

export async function writeSummary(summary: unknown) {
  await ensureShadowDir();
  await writeFile(shadowPath("summary.json"), JSON.stringify(summary, null, 2), "utf8");
}

export async function readSummary<T = unknown>(): Promise<T | null> {
  if (!existsSync(shadowPath("summary.json"))) return null;
  return JSON.parse(await readFile(shadowPath("summary.json"), "utf8")) as T;
}

export async function readDecisions(): Promise<ShadowReviewDecision[]> {
  if (!existsSync(shadowPath("decisions.json"))) return [];
  return JSON.parse(await readFile(shadowPath("decisions.json"), "utf8")) as ShadowReviewDecision[];
}

export async function writeDecisions(decisions: ShadowReviewDecision[]) {
  await ensureShadowDir();
  await writeFile(shadowPath("decisions.json"), JSON.stringify(decisions, null, 2), "utf8");
}

export async function readCorrections(): Promise<CorrectionRecord[]> {
  if (!existsSync(shadowPath("corrections.json"))) return [];
  return JSON.parse(await readFile(shadowPath("corrections.json"), "utf8")) as CorrectionRecord[];
}

export async function writeCorrections(records: CorrectionRecord[]) {
  await ensureShadowDir();
  await writeFile(shadowPath("corrections.json"), JSON.stringify(records, null, 2), "utf8");
}

export async function writeProgress(progress: unknown) {
  await ensureShadowDir();
  await writeFile(shadowPath("progress.json"), JSON.stringify(progress, null, 2), "utf8");
}

export async function readProgress<T = Record<string, unknown>>(): Promise<T | null> {
  if (!existsSync(shadowPath("progress.json"))) return null;
  return JSON.parse(await readFile(shadowPath("progress.json"), "utf8")) as T;
}

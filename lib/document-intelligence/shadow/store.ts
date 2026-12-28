import { appendFile, copyFile, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { CorrectionRecord, ShadowDocumentResult, ShadowInventoryRow, ShadowReviewDecision } from "./types";

export const SHADOW_DIR = join(process.cwd(), ".data", "ocr-shadow");
const BACKUP_DIR = join(SHADOW_DIR, "backups");
const MAX_BACKUPS = 20;

type CacheEntry<T> = { mtimeMs: number; value: T };
const resultsCache: { current: CacheEntry<ShadowDocumentResult[]> | null } = { current: null };

export function shadowPath(...parts: string[]) {
  return join(SHADOW_DIR, ...parts);
}

export async function ensureShadowDir() {
  await mkdir(SHADOW_DIR, { recursive: true });
}

async function atomicWrite(filePath: string, contents: string) {
  await ensureShadowDir();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, contents, "utf8");
  await rename(tempPath, filePath);
}

async function backupIfPresent(fileName: string) {
  const source = shadowPath(fileName);
  if (!existsSync(source)) return;
  await mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await copyFile(source, join(BACKUP_DIR, `${fileName}.${stamp}`));
  const files = (await readdir(BACKUP_DIR))
    .filter((name) => name.startsWith(`${fileName}.`))
    .sort();
  const extra = files.slice(0, Math.max(0, files.length - MAX_BACKUPS));
  for (const name of extra) {
    await unlink(join(BACKUP_DIR, name)).catch(() => undefined);
  }
}

export async function writeInventory(rows: ShadowInventoryRow[]) {
  await atomicWrite(shadowPath("inventory.json"), JSON.stringify(rows));
}

export async function readInventory(): Promise<ShadowInventoryRow[]> {
  if (!existsSync(shadowPath("inventory.json"))) return [];
  return JSON.parse(await readFile(shadowPath("inventory.json"), "utf8")) as ShadowInventoryRow[];
}

export async function appendResult(result: ShadowDocumentResult) {
  await ensureShadowDir();
  await appendFile(shadowPath("results.jsonl"), `${JSON.stringify(result)}\n`, "utf8");
  resultsCache.current = null;
}

export async function writeResults(rows: ShadowDocumentResult[]) {
  await backupIfPresent("results.jsonl");
  await atomicWrite(shadowPath("results.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
  resultsCache.current = null;
}

export async function readResults(): Promise<ShadowDocumentResult[]> {
  const filePath = shadowPath("results.jsonl");
  if (!existsSync(filePath)) return [];
  const mtimeMs = (await stat(filePath)).mtimeMs;
  if (resultsCache.current && resultsCache.current.mtimeMs === mtimeMs) {
    return resultsCache.current.value;
  }
  const text = await readFile(filePath, "utf8");
  const latest = new Map<string, ShadowDocumentResult>();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as ShadowDocumentResult;
    latest.set(row.documentId, row);
  }
  const value = [...latest.values()];
  resultsCache.current = { mtimeMs, value };
  return value;
}

export async function writeSummary(summary: unknown) {
  await atomicWrite(shadowPath("summary.json"), JSON.stringify(summary, null, 2));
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
  await backupIfPresent("decisions.json");
  await atomicWrite(shadowPath("decisions.json"), JSON.stringify(decisions, null, 2));
}

export async function readCorrections(): Promise<CorrectionRecord[]> {
  if (!existsSync(shadowPath("corrections.json"))) return [];
  return JSON.parse(await readFile(shadowPath("corrections.json"), "utf8")) as CorrectionRecord[];
}

export async function writeCorrections(records: CorrectionRecord[]) {
  await backupIfPresent("corrections.json");
  await atomicWrite(shadowPath("corrections.json"), JSON.stringify(records, null, 2));
}

export type ShadowReviewState = {
  lastDocumentId: string | null;
  lastDocumentType: string | null;
  lastTemplate: string | null;
  updatedAt: string;
};

export async function readReviewState(): Promise<ShadowReviewState | null> {
  if (!existsSync(shadowPath("review-state.json"))) return null;
  return JSON.parse(await readFile(shadowPath("review-state.json"), "utf8")) as ShadowReviewState;
}

export async function writeReviewState(state: ShadowReviewState) {
  await atomicWrite(shadowPath("review-state.json"), JSON.stringify(state, null, 2));
}

export async function writeProgress(progress: unknown) {
  await atomicWrite(shadowPath("progress.json"), JSON.stringify(progress, null, 2));
}

export async function readProgress<T = Record<string, unknown>>(): Promise<T | null> {
  if (!existsSync(shadowPath("progress.json"))) return null;
  return JSON.parse(await readFile(shadowPath("progress.json"), "utf8")) as T;
}

export async function restoreLatestShadowBackup(fileName: "decisions.json" | "corrections.json" | "results.jsonl") {
  if (!existsSync(BACKUP_DIR)) return false;
  const files = (await readdir(BACKUP_DIR))
    .filter((name) => name.startsWith(`${fileName}.`))
    .sort();
  const latest = files.at(-1);
  if (!latest) return false;
  await copyFile(join(BACKUP_DIR, latest), shadowPath(fileName));
  if (fileName === "results.jsonl") resultsCache.current = null;
  return true;
}

import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { createDemoAcademySnapshot } from "../content/demo-course";
import type { AcademyStoreSnapshot } from "../domain";
import type { AcademyRepository } from "./types";

const DATA_PATH = join(process.cwd(), ".data", "academy-local.json");

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadFromDisk(): AcademyStoreSnapshot | null {
  try {
    const raw = readFileSync(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw) as AcademyStoreSnapshot;
    if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.lessons)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveToDisk(snapshot: AcademyStoreSnapshot) {
  mkdirSync(dirname(DATA_PATH), { recursive: true });
  writeFileSync(DATA_PATH, JSON.stringify(snapshot, null, 2));
}

export function createMemoryAcademyRepository(options?: { persist?: boolean }): AcademyRepository {
  const persist = options?.persist === true;
  let snapshot = persist ? loadFromDisk() ?? createDemoAcademySnapshot() : createDemoAcademySnapshot();

  return {
    read() {
      return clone(snapshot);
    },
    write(next) {
      snapshot = clone(next);
      if (persist) saveToDisk(snapshot);
    },
    reset() {
      snapshot = createDemoAcademySnapshot();
      if (persist) saveToDisk(snapshot);
    },
  };
}

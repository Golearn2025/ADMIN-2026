import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { createDemoAcademySnapshot, DEMO_VERSION_ID } from "../content/demo-course";
import type { AcademyStoreSnapshot } from "../domain";
import { collapseQuestions, expandQuestions } from "../programme/bank";
import { normaliseLessonContent } from "../validation/lesson";
import type { AcademyRepository } from "./types";

const DEFAULT_DATA_PATH = join(process.cwd(), ".data", "academy-local.json");

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normaliseSnapshot(snapshot: AcademyStoreSnapshot): AcademyStoreSnapshot {
  return {
    ...snapshot,
    learners: snapshot.learners ?? [],
    drivers: snapshot.drivers ?? [],
    lessons: snapshot.lessons.map((lesson) => ({
      ...lesson,
      content: normaliseLessonContent(lesson.content),
    })),
  };
}

function mergeMissingDemoContent(snapshot: AcademyStoreSnapshot): AcademyStoreSnapshot {
  const demo = createDemoAcademySnapshot();
  const next = normaliseSnapshot(snapshot);
  const demoVersion = next.versions.find((item) => item.id === DEMO_VERSION_ID);
  if (!demoVersion || demoVersion.status !== "draft") return next;
  demo.modules.forEach((module) => {
    if (!next.modules.some((item) => item.id === module.id)) {
      next.modules.push(module);
    }
  });
  demo.lessons.forEach((lesson) => {
    if (!next.lessons.some((item) => item.id === lesson.id)) {
      next.lessons.push({ ...lesson, content: normaliseLessonContent(lesson.content) });
    }
  });
  return next;
}

function loadFromDisk(dataPath: string): AcademyStoreSnapshot | null {
  try {
    const raw = readFileSync(dataPath, "utf8");
    const parsed = JSON.parse(raw) as AcademyStoreSnapshot;
    if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.lessons)) return null;
    return mergeMissingDemoContent(parsed);
  } catch {
    return null;
  }
}

function saveToDisk(dataPath: string, snapshot: AcademyStoreSnapshot) {
  mkdirSync(dirname(dataPath), { recursive: true });
  writeFileSync(dataPath, JSON.stringify(snapshot, null, 2));
}

export function createMemoryAcademyRepository(options?: { persist?: boolean; dataPath?: string }): AcademyRepository {
  const persist = options?.persist === true;
  const dataPath = options?.dataPath ?? DEFAULT_DATA_PATH;
  let snapshot = persist ? loadFromDisk(dataPath) ?? createDemoAcademySnapshot() : createDemoAcademySnapshot();

  return {
    read() {
      const copy = clone(snapshot);
      return { ...copy, lessons: expandQuestions(copy.lessons) };
    },
    write(next) {
      snapshot = clone({ ...next, lessons: collapseQuestions(next.lessons) });
      if (persist) saveToDisk(dataPath, snapshot);
    },
    reset() {
      snapshot = createDemoAcademySnapshot();
      if (persist) saveToDisk(dataPath, snapshot);
    },
  };
}

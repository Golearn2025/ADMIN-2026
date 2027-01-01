import type { AcademyStoreSnapshot } from "../domain";

export interface AcademyRepository {
  read(): AcademyStoreSnapshot;
  write(next: AcademyStoreSnapshot): void;
  reset(): void;
}

export interface AcademyAsyncRepository {
  read(): Promise<AcademyStoreSnapshot>;
  write(next: AcademyStoreSnapshot): Promise<void>;
  reset(): Promise<void>;
}

export const ACADEMY_TABLES = [
  "academy_media",
  "academy_courses",
  "academy_course_versions",
  "academy_modules",
  "academy_lessons",
  "academy_learners",
  "academy_enrolments",
  "academy_lesson_progress",
  "academy_audit",
] as const;

export type AcademyTableName = (typeof ACADEMY_TABLES)[number];

export type AcademyDbRow = Record<string, unknown>;

export interface AcademyDbClient {
  organizationId: string;
  select(table: AcademyTableName): Promise<AcademyDbRow[]>;
  upsert(table: AcademyTableName, rows: AcademyDbRow[]): Promise<void>;
  deleteMissing(table: AcademyTableName, keepIds: string[]): Promise<void>;
}

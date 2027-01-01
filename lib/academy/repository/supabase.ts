import { createAdminClient } from "@/lib/supabase/admin";
import type { AcademyStoreSnapshot } from "../domain";
import { isAcademySupabaseRepositoryEnabled } from "../gate";
import { assertLiveAcademyIdentity } from "../identity";
import { rowsFromSnapshot, snapshotFromRows } from "./mapping";
import type { AcademyAsyncRepository, AcademyDbClient, AcademyDbRow, AcademyTableName } from "./types";

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("Academy Supabase repository is server-only.");
  }
}

export function createSupabaseAcademyDbClient(): AcademyDbClient {
  assertServerOnly();
  const admin = createAdminClient();
  if (!admin) {
    throw new Error("Academy Supabase repository requires a server-side admin client.");
  }
  return {
    async select(table) {
      const { data, error } = await admin.from(table).select("*");
      if (error) throw new Error("Academy database read failed.");
      return (data ?? []) as AcademyDbRow[];
    },
    async upsert(table, rows) {
      if (rows.length === 0) return;
      const { error } = await admin.from(table).upsert(rows, { onConflict: "id" });
      if (error) throw new Error("Academy database write failed.");
    },
    async deleteMissing(table, keepIds) {
      const existing = await this.select(table);
      const remove = existing.map((row) => String(row.id)).filter((id) => !keepIds.includes(id));
      if (remove.length === 0) return;
      const { error } = await admin.from(table).delete().in("id", remove);
      if (error) throw new Error("Academy database delete failed.");
    },
  };
}

const WRITE_ORDER: AcademyTableName[] = [
  "academy_media",
  "academy_courses",
  "academy_course_versions",
  "academy_modules",
  "academy_lessons",
  "academy_learners",
  "academy_enrolments",
  "academy_lesson_progress",
  "academy_audit",
];

const DELETE_ORDER: AcademyTableName[] = [...WRITE_ORDER].reverse();

export function createSupabaseAcademyRepository(client: AcademyDbClient): AcademyAsyncRepository {
  assertServerOnly();
  return {
    async read() {
      const [media, courses, versions, modules, lessons, enrolments, progress, audit] = await Promise.all([
        client.select("academy_media"),
        client.select("academy_courses"),
        client.select("academy_course_versions"),
        client.select("academy_modules"),
        client.select("academy_lessons"),
        client.select("academy_enrolments"),
        client.select("academy_lesson_progress"),
        client.select("academy_audit"),
      ]);
      return snapshotFromRows({ media, courses, versions, modules, lessons, enrolments, progress, audit });
    },
    async write(next: AcademyStoreSnapshot) {
      assertLiveAcademyIdentity(next);
      const rows = rowsFromSnapshot(next);
      for (const table of WRITE_ORDER) {
        await client.upsert(table, rows[table] ?? []);
      }
      for (const table of DELETE_ORDER) {
        if (table === "academy_learners" || table === "academy_audit") continue;
        const keep = (rows[table] ?? []).map((row) => String(row.id));
        await client.deleteMissing(table, keep);
      }
    },
    async reset() {
      throw new Error("Academy live repository cannot reset production learning history.");
    },
  };
}

export function getEnabledSupabaseAcademyRepository(): AcademyAsyncRepository | null {
  if (!isAcademySupabaseRepositoryEnabled()) return null;
  return createSupabaseAcademyRepository(createSupabaseAcademyDbClient());
}

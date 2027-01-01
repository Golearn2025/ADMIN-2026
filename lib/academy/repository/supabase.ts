import { createAdminClient } from "@/lib/supabase/admin";
import type { AcademyStoreSnapshot } from "../domain";
import { isAcademySupabaseRepositoryEnabled } from "../gate";
import { assertLiveAcademyIdentity, isUuid } from "../identity";
import { rowsFromSnapshot, snapshotFromRows } from "./mapping";
import type { AcademyAsyncRepository, AcademyDbClient, AcademyDbRow, AcademyTableName } from "./types";

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("Academy Supabase repository is server-only.");
  }
}

export function createSupabaseAcademyDbClient(organizationId: string): AcademyDbClient {
  assertServerOnly();
  if (!isUuid(organizationId)) {
    throw new Error("Academy live repository requires an organisation UUID.");
  }
  const admin = createAdminClient();
  if (!admin) {
    throw new Error("Academy Supabase repository requires a server-side admin client.");
  }
  return {
    organizationId,
    async select(table) {
      const { data, error } = await admin.from(table).select("*").eq("organization_id", organizationId);
      if (error) throw new Error("Academy database read failed.");
      return (data ?? []) as AcademyDbRow[];
    },
    async upsert(table, rows) {
      if (rows.length === 0) return;
      if (rows.some((row) => row.organization_id !== organizationId)) {
        throw new Error("Academy database write is limited to the authorised organisation.");
      }
      const { error } = await admin.from(table).upsert(rows, { onConflict: "id" });
      if (error) throw new Error("Academy database write failed.");
    },
    async deleteMissing() {
      throw new Error("Academy live repository does not delete historical learning rows.");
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

export function createSupabaseAcademyRepository(client: AcademyDbClient): AcademyAsyncRepository {
  assertServerOnly();
  if (!isUuid(client.organizationId)) {
    throw new Error("Academy live repository requires an organisation UUID.");
  }
  return {
    async read() {
      const [media, courses, versions, modules, lessons, learners, enrolments, progress, audit] = await Promise.all([
        client.select("academy_media"),
        client.select("academy_courses"),
        client.select("academy_course_versions"),
        client.select("academy_modules"),
        client.select("academy_lessons"),
        client.select("academy_learners"),
        client.select("academy_enrolments"),
        client.select("academy_lesson_progress"),
        client.select("academy_audit"),
      ]);
      if (learners.some((row) => row.organization_id !== client.organizationId)) {
        throw new Error("Academy live read is limited to the authorised organisation.");
      }
      return snapshotFromRows({ media, courses, versions, modules, lessons, enrolments, progress, audit });
    },
    async write(next: AcademyStoreSnapshot) {
      assertLiveAcademyIdentity(next);
      const rows = rowsFromSnapshot(next);
      const scoped = Object.values(rows).flat();
      if (scoped.some((row) => row.organization_id && row.organization_id !== client.organizationId)) {
        throw new Error("Academy live write is limited to the authorised organisation.");
      }
      const existingLearners = await client.select("academy_learners");
      const existingLearnerIds = new Set(existingLearners.map((row) => String(row.id)));
      for (const table of WRITE_ORDER) {
        if (table === "academy_learners") {
          const inserts = (rows.academy_learners ?? []).filter((row) => !existingLearnerIds.has(String(row.id)));
          await client.upsert(table, inserts);
          continue;
        }
        await client.upsert(table, rows[table] ?? []);
      }
    },
    async reset() {
      throw new Error("Academy live repository cannot reset production learning history.");
    },
  };
}

export function getEnabledSupabaseAcademyRepository(organizationId?: string): AcademyAsyncRepository | null {
  if (!isAcademySupabaseRepositoryEnabled()) return null;
  if (!organizationId) {
    throw new Error("Academy live repository requires an authorised organisation.");
  }
  return createSupabaseAcademyRepository(createSupabaseAcademyDbClient(organizationId));
}

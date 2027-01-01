import type { AcademyDbClient, AcademyDbRow, AcademyTableName } from "./types";
import { ACADEMY_TABLES } from "./types";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createMockAcademyDbClient(
  organizationId: string,
  seed?: Partial<Record<AcademyTableName, AcademyDbRow[]>>
): AcademyDbClient & {
  tables: Record<AcademyTableName, AcademyDbRow[]>;
} {
  const tables = Object.fromEntries(ACADEMY_TABLES.map((table) => [table, clone(seed?.[table] ?? [])])) as Record<
    AcademyTableName,
    AcademyDbRow[]
  >;

  return {
    organizationId,
    tables,
    async select(table) {
      return clone(tables[table].filter((row) => row.organization_id === organizationId || row.organization_id == null));
    },
    async upsert(table, rows) {
      const current = tables[table];
      rows.forEach((row) => {
        if (row.organization_id && row.organization_id !== organizationId) {
          throw new Error("Academy mock client rejected a cross-organisation write.");
        }
        const id = String(row.id);
        const index = current.findIndex((item) => String(item.id) === id);
        if (index >= 0) current[index] = clone(row);
        else current.push(clone(row));
      });
    },
    async deleteMissing(table, keepIds) {
      tables[table] = tables[table].filter(
        (row) => row.organization_id !== organizationId || keepIds.includes(String(row.id))
      );
    },
  };
}

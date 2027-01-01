import type { AcademyDbClient, AcademyDbRow, AcademyTableName } from "./types";
import { ACADEMY_TABLES } from "./types";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createMockAcademyDbClient(seed?: Partial<Record<AcademyTableName, AcademyDbRow[]>>): AcademyDbClient & {
  tables: Record<AcademyTableName, AcademyDbRow[]>;
} {
  const tables = Object.fromEntries(ACADEMY_TABLES.map((table) => [table, clone(seed?.[table] ?? [])])) as Record<
    AcademyTableName,
    AcademyDbRow[]
  >;

  return {
    tables,
    async select(table) {
      return clone(tables[table]);
    },
    async upsert(table, rows) {
      const current = tables[table];
      rows.forEach((row) => {
        const id = String(row.id);
        const index = current.findIndex((item) => String(item.id) === id);
        if (index >= 0) current[index] = clone(row);
        else current.push(clone(row));
      });
    },
    async deleteMissing(table, keepIds) {
      tables[table] = tables[table].filter((row) => keepIds.includes(String(row.id)));
    },
  };
}

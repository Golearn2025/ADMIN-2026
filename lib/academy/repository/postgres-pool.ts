import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { getSafeAcademyLocalDatabaseConfig } from "../local-db";

let pool: Pool | null = null;

export function getAcademyPostgresPool(): Pool {
  if (!pool) {
    const config = getSafeAcademyLocalDatabaseConfig();
    pool = new Pool({
      connectionString: config.url,
      max: 8,
      idleTimeoutMillis: 10_000,
    });
  }
  return pool;
}

export async function closeAcademyPostgresPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export async function withAcademyClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getAcademyPostgresPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function academyQuery<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await client.query<T>(sql, params);
  return result.rows;
}

type Page = PromiseLike<{ data: unknown; error: { message: string } | null; count?: number | null }>;
type Query = { gt(column: string, value: string): Query; order(column: string): Query; limit(n: number): Page };

export const READ_PAGE = 1000;
export const EXACT = { count: "exact" } as const;

/**
 * Reads every matching row. `build` must select with EXACT.
 * Pages follow a unique key, so rows added or removed meanwhile cannot shift later pages,
 * and the reported total decides when to stop, whatever row cap the API applies.
 */
export async function readAll<T>(build: () => unknown, key = "id", fallback = "Academy read failed."): Promise<T[]> {
  const rows: T[] = [];
  let after: string | null = null;
  for (;;) {
    let query = build() as Query;
    if (after !== null) query = query.gt(key, after);
    const { data, error, count } = await query.order(key).limit(READ_PAGE);
    if (error) throw new Error(error.message || fallback);
    if (!Array.isArray(data) || typeof count !== "number") throw new Error(`${fallback} The number of rows is unknown.`);
    const page = data as T[];
    if (!page.length && count > 0) throw new Error(`${fallback} Some rows could not be read.`);
    for (const row of page) rows.push(row);
    if (page.length >= count) return rows;
    const next = (page[page.length - 1] as Record<string, unknown>)[key];
    if (typeof next !== "string" || next === after) throw new Error(`${fallback} Reading stopped early.`);
    after = next;
  }
}

/** Same as readAll for a list of keys, in chunks that keep request URLs short. */
export async function readAllIn<T>(values: string[], build: (chunk: string[]) => unknown, key = "id"): Promise<T[]> {
  const unique = [...new Set(values)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 100) chunks.push(unique.slice(i, i + 100));
  return (await Promise.all(chunks.map((c) => readAll<T>(() => build(c), key)))).flat();
}

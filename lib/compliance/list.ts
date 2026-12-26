export type ListParams = {
  page: number;
  pageSize: number;
  q: string;
};

export function readListParams(searchParams: URLSearchParams): ListParams {
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(searchParams.get("pageSize") || 20) || 20));
  return {
    page,
    pageSize,
    q: (searchParams.get("q") || "").trim(),
  };
}

export function rangeFor(page: number, pageSize: number) {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function sanitizeSearch(value: string) {
  return value.replace(/[%_,.()]/g, " ").replace(/\s+/g, " ").trim();
}

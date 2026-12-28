import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationProps {
  page: number;
  pageSize: number;
  totalRows: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  numbered?: boolean;
  itemNoun?: string;
}

function pageItems(page: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);
  if (start > 2) items.push("ellipsis");
  for (let value = start; value <= end; value += 1) items.push(value);
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

export function Pagination({
  page,
  pageSize,
  totalRows,
  onPageChange,
  onPageSizeChange,
  numbered = false,
  itemNoun,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize) || 1);
  const startRow = totalRows === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(page * pageSize, totalRows);

  const canGoPrevious = page > 1;
  const canGoNext = page < totalPages && totalRows > 0;
  const noun = itemNoun ? ` ${itemNoun}` : "";

  if (numbered) {
    return (
      <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-card px-3 py-3 sm:flex-row sm:flex-nowrap sm:items-center sm:gap-3 sm:overflow-x-auto sm:px-4">
        <p className="text-sm text-muted-foreground">
          {totalRows === 0
            ? `Showing 0 of 0${noun}`
            : `Showing ${startRow}–${endRow} of ${totalRows}${noun}`}
        </p>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Rows per page:
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
        <div className="flex flex-nowrap items-center gap-1 overflow-x-auto">
          <Button type="button" variant="outline" size="sm" disabled={!canGoPrevious} onClick={() => onPageChange(page - 1)}>
            Previous
          </Button>
          {pageItems(page, totalPages).map((item, index) =>
            item === "ellipsis" ? (
              <span key={`e-${index}`} className="px-1 text-sm text-muted-foreground">
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                size="sm"
                variant="outline"
                className={item === page ? "border-[#D6B25E] bg-[#D6B25E] text-black hover:bg-[#D6B25E]" : ""}
                onClick={() => onPageChange(item)}
              >
                {item}
              </Button>
            )
          )}
          <Button type="button" variant="outline" size="sm" disabled={!canGoNext} onClick={() => onPageChange(page + 1)}>
            Next
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between border-t border-border bg-card px-6 py-4">
      <div className="flex items-center gap-6">
        {/* Page Size Selector */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>

        {/* Row Count */}
        <div className="text-sm text-muted-foreground">
          {totalRows === 0 ? (
            "No results"
          ) : (
            <>
              Showing {startRow}-{endRow} of {totalRows}
            </>
          )}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={!canGoPrevious}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>
        <div className="flex items-center gap-1 px-2">
          <span className="text-sm font-medium text-foreground">{page}</span>
          <span className="text-sm text-muted-foreground">of {totalPages}</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={!canGoNext}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

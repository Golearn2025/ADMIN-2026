import { EmptyState } from "@/components/common/empty-state";
import { LoadingSkeleton } from "@/components/common/loading-skeleton";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, LucideIcon } from "lucide-react";
import { Fragment, useState } from "react";

export type DataTableSortDir = "asc" | "desc";

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T, index: number) => React.ReactNode;
  width?: string;
  /** Optional th/td class overrides (e.g. tighter padding on checkbox col). */
  className?: string;
  sortable?: boolean;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  isLoading?: boolean;
  emptyIcon?: LucideIcon;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  // Expandable rows support
  getRowCanExpand?: (row: T) => boolean;
  renderExpandedRow?: (row: T) => React.ReactNode;
  // Custom key extractor for row uniqueness
  getRowKey?: (row: T, index: number) => string | number;
  getRowClassName?: (row: T) => string | undefined;
  /** Left edge ops bar (bookings). Rendered in its own cell — animations do not work on `<tr>`. */
  getRowLeadingBarClassName?: (row: T) => string | undefined;
  /**
   * When parent already scrolls (fillHeight shell), skip own overflow wrapper —
   * nested overflow-x-auto forces overflow-y:auto and expands past the viewport.
   */
  embedInScrollParent?: boolean;
  sortKey?: string;
  sortDir?: DataTableSortDir;
  onSortChange?: (key: string) => void;
  onRowClick?: (row: T) => void;
  compact?: boolean;
}

export function DataTable<T>({
  columns,
  rows,
  isLoading = false,
  emptyIcon,
  emptyTitle = "No data",
  emptyDescription = "No records found.",
  emptyAction,
  getRowCanExpand,
  renderExpandedRow,
  getRowKey = (_, index) => index,
  getRowClassName,
  getRowLeadingBarClassName,
  embedInScrollParent = false,
  sortKey,
  sortDir,
  onSortChange,
  onRowClick,
  compact = false,
}: DataTableProps<T>) {
  const [expandedRows, setExpandedRows] = useState<Set<string | number>>(new Set());

  const toggleRow = (rowIndex: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) {
        next.delete(rowIndex);
      } else {
        next.add(rowIndex);
      }
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <LoadingSkeleton variant="table" rows={5} />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  const hasExpandableRows = getRowCanExpand && renderExpandedRow;
  const hasLeadingBarColumn = !!getRowLeadingBarClassName;
  const expandedColSpan =
    columns.length + (hasExpandableRows ? 1 : 0) + (hasLeadingBarColumn ? 1 : 0);

  return (
    <div
      className={cn(embedInScrollParent ? "min-w-0" : "overflow-x-auto")}
      role="region"
      aria-label="Data table"
    >
      <table className="w-full max-sm:table-fixed" role="table">
        <thead className="sticky top-0 z-10 bg-muted/50">
          <tr className="border-b border-border bg-muted/50" role="row">
            {hasLeadingBarColumn && (
              <th className="booking-ops-bar-cell p-0" scope="col" aria-hidden />
            )}
            {hasExpandableRows && (
              <th className="px-3 py-3 w-10" scope="col" aria-label="Expand row"></th>
            )}
            {columns.map((column) => {
              const canSort = Boolean(column.sortable && onSortChange);
              const isActive = canSort && sortKey === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    compact
                      ? "px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-3"
                      : "px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground",
                    column.className
                  )}
                  style={{ width: column.width }}
                  aria-sort={
                    isActive ? (sortDir === "desc" ? "descending" : "ascending") : "none"
                  }
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={() => onSortChange?.(column.key)}
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-foreground"
                    >
                      {column.header}
                      <span className="text-[10px] text-muted-foreground">
                        {isActive ? (sortDir === "desc" ? "↓" : "↑") : "↕"}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {rows.map((row, rowIndex) => {
            const canExpand = hasExpandableRows && getRowCanExpand(row);
            const isExpanded = expandedRows.has(rowIndex);
            const leadingBarClass = hasLeadingBarColumn
              ? getRowLeadingBarClassName?.(row)
              : undefined;

            return (
              <Fragment key={rowIndex}>
                <tr
                  className={[
                    "transition-colors hover:bg-muted/50",
                    onRowClick ? "cursor-pointer" : "",
                    compact ? "h-[72px]" : "",
                    getRowClassName?.(row) || "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  role="row"
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {hasLeadingBarColumn && (
                    <td className="booking-ops-bar-cell" role="cell" aria-hidden>
                      {leadingBarClass ? <span className={leadingBarClass} /> : null}
                    </td>
                  )}
                  {hasExpandableRows && (
                    <td className="px-3 py-4 w-10" role="cell">
                      {canExpand && (
                        <button
                          onClick={() => toggleRow(rowIndex)}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          aria-label={isExpanded ? "Collapse row" : "Expand row"}
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </td>
                  )}
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        compact ? "px-2 py-2 text-sm text-foreground sm:px-3" : "px-6 py-4 text-sm text-foreground",
                        column.className
                      )}
                      role="cell"
                    >
                      {column.cell(row, rowIndex)}
                    </td>
                  ))}
                </tr>
                {canExpand && isExpanded && (
                  <tr key={`${rowIndex}-expanded`}>
                    <td colSpan={expandedColSpan} className="px-6 py-4 bg-muted/30">
                      {renderExpandedRow(row)}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

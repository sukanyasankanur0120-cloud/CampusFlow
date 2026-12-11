"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { TableSkeleton } from "@/components/shared/skeleton-loaders";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  accessor: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  className?: string;
}

export interface DataTableFilter<T> {
  id: string;
  label: string;
  options: Array<{ label: string; value: string }>;
  predicate: (row: T, value: string) => boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchableText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: DataTableFilter<T>[];
  pageSize?: number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  toolbarExtra?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchableText,
  searchPlaceholder = "Search records...",
  filters = [],
  pageSize = 10,
  loading = false,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search query or active filters.",
  onRowClick,
  toolbarExtra,
}: DataTableProps<T>) {
  const [search, setSearch] = React.useState("");
  const [activeFilters, setActiveFilters] = React.useState<Record<string, string>>({});
  const [sortCol, setSortCol] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("asc");
  const [page, setPage] = React.useState(1);

  const filteredData = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((row) => {
      if (q && searchableText && !searchableText(row).toLowerCase().includes(q)) {
        return false;
      }
      for (const filter of filters) {
        const selected = activeFilters[filter.id];
        if (selected && selected !== "__all__" && !filter.predicate(row, selected)) {
          return false;
        }
      }
      return true;
    });
  }, [activeFilters, data, filters, search, searchableText]);

  const sortedData = React.useMemo(() => {
    if (!sortCol) return filteredData;
    const col = columns.find((c) => c.id === sortCol);
    if (!col?.sortValue) return filteredData;
    const getter = col.sortValue;
    return [...filteredData].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [columns, filteredData, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = sortedData.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const toggleSort = (id: string) => {
    if (sortCol !== id) {
      setSortCol(id);
      setSortDir("asc");
      return;
    }
    if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortCol(null);
    }
  };

  if (loading) {
    return <TableSkeleton rows={Math.min(pageSize, 6)} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {searchableText ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="pl-9"
              />
            </div>
          ) : null}

          {filters.map((filter) => (
            <div key={filter.id} className="w-full sm:w-44">
              <Select
                value={activeFilters[filter.id] ?? "__all__"}
                onValueChange={(value) => {
                  setActiveFilters((prev) => ({ ...prev, [filter.id]: value }));
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label={filter.label}>
                  <SelectValue placeholder={filter.label} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All {filter.label}</SelectItem>
                  {filter.options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        {toolbarExtra ? <div className="flex items-center gap-2">{toolbarExtra}</div> : null}
      </div>

      {paginatedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  {columns.map((column) => (
                    <th key={column.id} className={cn("px-4 py-3", column.className)}>
                      {column.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.id)}
                          className="inline-flex items-center gap-1.5 hover:text-foreground cursor-pointer"
                        >
                          <span>{column.header}</span>
                          {sortCol === column.id ? (
                            sortDir === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 text-brand-blue" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-brand-blue" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedRows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "transition-colors",
                      onRowClick && "cursor-pointer hover:bg-secondary/40"
                    )}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={cn("px-4 py-3.5 align-middle", column.className)}
                      >
                        {column.accessor(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row">
            <span>
              Showing{" "}
              <strong className="font-medium text-foreground">
                {(safePage - 1) * pageSize + 1}
              </strong>
              –
              <strong className="font-medium text-foreground">
                {Math.min(safePage * pageSize, sortedData.length)}
              </strong>{" "}
              of{" "}
              <strong className="font-medium text-foreground">
                {sortedData.length}
              </strong>
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span className="px-2 tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

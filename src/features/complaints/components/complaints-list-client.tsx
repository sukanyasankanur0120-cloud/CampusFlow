"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import type { EnrichedComplaintSummary } from "@/server/complaints/queries";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { Badge } from "@/components/ui/badge";
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from "@/lib/workflow/state-machine";
import { formatRelativeDate } from "@/lib/utils";

interface ComplaintsListClientProps {
  complaints: EnrichedComplaintSummary[];
  detailBasePath: string;
  currentUserId: string;
  showScopeFilter?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function ComplaintsListClient({
  complaints,
  detailBasePath,
  currentUserId,
  showScopeFilter = false,
  emptyTitle = "No complaints found",
  emptyDescription = "Complaints matching your criteria will appear here.",
}: ComplaintsListClientProps) {
  const router = useRouter();

  const columns = React.useMemo<DataTableColumn<EnrichedComplaintSummary>[]>(
    () => [
      {
        id: "ticket",
        header: "Ticket",
        sortValue: (row) => row.ticket_id,
        accessor: (row) => (
          <div className="space-y-0.5">
            <p className="font-mono text-xs font-semibold tabular-nums text-brand-blue">
              {row.ticket_id}
            </p>
            {row.sla_breached ? (
              <Badge variant="danger" className="px-1.5 py-0 text-[10px]">
                <AlertTriangle className="h-2.5 w-2.5" />
                SLA Overdue
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        id: "title",
        header: "Issue & Location",
        sortValue: (row) => row.title.toLowerCase(),
        accessor: (row) => (
          <div className="min-w-44 max-w-md space-y-0.5">
            <p className="truncate font-medium text-foreground">{row.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {row.location_name} &middot; {row.building} ({row.room})
            </p>
          </div>
        ),
      },
      {
        id: "category",
        header: "Category",
        sortValue: (row) => row.category,
        accessor: (row) => (
          <span className="text-xs text-muted-foreground">
            {CATEGORY_LABELS[row.category]}
          </span>
        ),
      },
      {
        id: "priority",
        header: "Priority",
        sortValue: (row) => row.priority,
        accessor: (row) => <PriorityBadge priority={row.priority} />,
      },
      {
        id: "status",
        header: "Status",
        sortValue: (row) => row.status,
        accessor: (row) => <StatusBadge status={row.status} />,
      },
      {
        id: "created_at",
        header: "Submitted",
        sortValue: (row) => new Date(row.created_at).getTime(),
        accessor: (row) => (
          <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            {formatRelativeDate(row.created_at)}
          </span>
        ),
      },
    ],
    []
  );

  const filters = React.useMemo<DataTableFilter<EnrichedComplaintSummary>[]>(() => {
    const base: DataTableFilter<EnrichedComplaintSummary>[] = [
      {
        id: "status",
        label: "Status",
        options: Object.entries(STATUS_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
        predicate: (row, value) => row.status === value,
      },
      {
        id: "priority",
        label: "Priority",
        options: Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
        predicate: (row, value) => row.priority === value,
      },
      {
        id: "category",
        label: "Category",
        options: Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
        predicate: (row, value) => row.category === value,
      },
    ];

    if (showScopeFilter) {
      base.unshift({
        id: "scope",
        label: "Scope",
        options: [
          { value: "mine", label: "My Reports" },
          { value: "department", label: "Department Reports" },
        ],
        predicate: (row, value) =>
          value === "mine"
            ? row.reporter_id === currentUserId
            : row.reporter_id !== currentUserId,
      });
    }

    return base;
  }, [currentUserId, showScopeFilter]);

  return (
    <DataTable
      data={complaints}
      columns={columns}
      rowKey={(row) => row.id}
      searchableText={(row) =>
        `${row.ticket_id} ${row.title} ${row.location_name} ${row.building} ${row.room} ${row.location_code}`
      }
      searchPlaceholder="Search ticket ID, title, or location..."
      filters={filters}
      pageSize={10}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      onRowClick={(row) => router.push(`${detailBasePath}/${row.id}`)}
    />
  );
}

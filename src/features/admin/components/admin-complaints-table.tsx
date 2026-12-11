"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import type {
  EnrichedComplaintSummary,
  StaffWorkloadItem,
} from "@/server/complaints/queries";
import { bulkAdminComplaintsAction } from "@/features/admin/actions";
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from "@/lib/workflow/state-machine";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRelativeDate } from "@/lib/utils";

interface AdminComplaintsTableProps {
  complaints: EnrichedComplaintSummary[];
  departments: Array<{ id: string; name: string }>;
  locations: Array<{ id: string; name: string; code: string }>;
  staffList: StaffWorkloadItem[];
  initialLocationId?: string;
}

export function AdminComplaintsTable({
  complaints,
  departments,
  locations,
  staffList,
  initialLocationId,
}: AdminComplaintsTableProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("__all__");
  const [priorityFilter, setPriorityFilter] = React.useState("__all__");
  const [categoryFilter, setCategoryFilter] = React.useState("__all__");
  const [deptFilter, setDeptFilter] = React.useState("__all__");
  const [locationFilter, setLocationFilter] = React.useState(
    initialLocationId ?? "__all__"
  );
  const [dateRange, setDateRange] = React.useState<"all" | "7" | "30" | "90">("all");
  const [onlyOverdue, setOnlyOverdue] = React.useState(false);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkStaffId, setBulkStaffId] = React.useState("");
  const [bulkConfirm, setBulkConfirm] = React.useState<
    "mark_under_review" | "close" | "assign_staff" | null
  >(null);
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [nowMs] = React.useState(() => Date.now());
  const [page, setPage] = React.useState(1);
  const pageSize = 15;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const minTs =
      dateRange === "all"
        ? 0
        : nowMs - Number(dateRange) * 24 * 60 * 60 * 1000;

    return complaints.filter((c) => {
      if (q) {
        const hay =
          `${c.ticket_id} ${c.title} ${c.location_name} ${c.location_code} ${c.reporter_name} ${c.assigned_staff_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter !== "__all__" && c.status !== statusFilter) return false;
      if (priorityFilter !== "__all__" && c.priority !== priorityFilter) return false;
      if (categoryFilter !== "__all__" && c.category !== categoryFilter) return false;
      if (deptFilter !== "__all__" && c.department_id !== deptFilter) return false;
      if (locationFilter !== "__all__" && c.location_id !== locationFilter) return false;
      if (onlyOverdue && !c.sla_breached) return false;
      if (minTs > 0 && new Date(c.created_at).getTime() < minTs) return false;
      return true;
    });
  }, [
    categoryFilter,
    complaints,
    dateRange,
    deptFilter,
    locationFilter,
    nowMs,
    onlyOverdue,
    priorityFilter,
    search,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleAllVisible = () => {
    const allVisibleSelected = rows.length > 0 && rows.every((r) => selectedIds.has(r.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const r of rows) {
        if (allVisibleSelected) next.delete(r.id);
        else next.add(r.id);
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runBulk = async () => {
    if (!bulkConfirm) return;
    setBulkBusy(true);
    try {
      const res = await bulkAdminComplaintsAction({
        complaintIds: Array.from(selectedIds),
        operation: bulkConfirm,
        staffId: bulkConfirm === "assign_staff" ? bulkStaffId : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Bulk update failed.");
        return;
      }
      setBulkConfirm(null);
      setSelectedIds(new Set());
      toast.success(`Updated ${res.updated ?? 0} complaints.`);
      router.refresh();
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Grid */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="relative xl:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ticket, title, reporter, location..."
            className="pl-9"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Statuses</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={priorityFilter}
          onValueChange={(v) => {
            setPriorityFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by priority">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Priorities</SelectItem>
            {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={categoryFilter}
          onValueChange={(v) => {
            setCategoryFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by category">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Categories</SelectItem>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={deptFilter}
          onValueChange={(v) => {
            setDeptFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by department">
            <SelectValue placeholder="Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Departments</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={dateRange}
          onValueChange={(v) => {
            setDateRange(v as "all" | "7" | "30" | "90");
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Date range">
            <SelectValue placeholder="Date Range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="7">Last 7 Days</SelectItem>
            <SelectItem value="30">Last 30 Days</SelectItem>
            <SelectItem value="90">Last 90 Days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Secondary filter row: Location + SLA Overdue toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-60">
            <Select
              value={locationFilter}
              onValueChange={(v) => {
                setLocationFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by location">
                <SelectValue placeholder="All Locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Locations</SelectItem>
                {locations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name} ({loc.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOverdue}
              onChange={(e) => {
                setOnlyOverdue(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-input accent-destructive"
            />
            SLA Overdue Only
          </label>
        </div>

        <p className="text-xs text-muted-foreground">
          Showing <strong className="text-foreground">{filtered.length}</strong> complaints
        </p>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-blue/40 bg-accent/50 px-4 py-3">
          <span className="text-xs font-semibold text-foreground">
            {selectedIds.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Select value={bulkStaffId} onValueChange={setBulkStaffId}>
                <SelectTrigger aria-label="Select staff for bulk assignment">
                  <SelectValue placeholder="Choose technician..." />
                </SelectTrigger>
                <SelectContent>
                  {staffList.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} ({s.activeCount} active)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="brand"
              size="sm"
              disabled={!bulkStaffId}
              onClick={() => setBulkConfirm("assign_staff")}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Bulk Assign
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBulkConfirm("mark_under_review")}
            >
              Mark Under Review
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setBulkConfirm("close")}
            >
              Bulk Close
            </Button>
          </div>
        </div>
      ) : null}

      {/* Table */}
      {rows.length === 0 ? (
        <EmptyState
          title="No complaints match your filters"
          description="Try broadening your search or resetting the filters above."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible rows"
                      checked={
                        rows.length > 0 && rows.every((r) => selectedIds.has(r.id))
                      }
                      onChange={toggleAllVisible}
                      className="h-4 w-4 rounded border-input accent-brand-blue"
                    />
                  </th>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Issue &amp; Location</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-secondary/40">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.ticket_id}`}
                        checked={selectedIds.has(row.id)}
                        onChange={() => toggleRow(row.id)}
                        className="h-4 w-4 rounded border-input accent-brand-blue"
                      />
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <Link
                        href={`/admin/complaints/${row.id}`}
                        className="font-mono text-xs font-semibold text-brand-blue hover:underline"
                      >
                        {row.ticket_id}
                      </Link>
                      {row.sla_breached ? (
                        <div className="mt-1">
                          <Badge variant="danger" className="px-1.5 py-0 text-[10px]">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Overdue
                          </Badge>
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <Link
                        href={`/admin/complaints/${row.id}`}
                        className="block max-w-md space-y-0.5"
                      >
                        <p className="truncate font-medium text-foreground hover:text-brand-blue">
                          {row.title}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {row.location_name} &middot; {row.department_name ?? "General"} &middot;{" "}
                          {row.reporter_name}
                        </p>
                      </Link>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <PriorityBadge priority={row.priority} />
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 align-middle text-xs text-muted-foreground">
                      {row.assigned_staff_name ?? (
                        <span className="text-amber-600 dark:text-amber-400">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 align-middle text-xs tabular-nums text-muted-foreground">
                      {formatRelativeDate(row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row">
            <span>
              Page <strong className="text-foreground">{safePage}</strong> of{" "}
              <strong className="text-foreground">{totalPages}</strong>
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

      <ConfirmDialog
        open={Boolean(bulkConfirm)}
        onOpenChange={(o) => !o && setBulkConfirm(null)}
        title="Confirm Bulk Action"
        description={`Apply this update to ${selectedIds.size} selected complaint(s)? This action is recorded in the audit log.`}
        confirmLabel="Apply to Selected"
        destructive={bulkConfirm === "close"}
        loading={bulkBusy}
        onConfirm={runBulk}
      />
    </div>
  );
}

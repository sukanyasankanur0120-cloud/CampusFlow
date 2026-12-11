import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Clock,
  Inbox,
  ShieldCheck,
  Star,
  UserX,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { listScopedComplaints } from "@/server/complaints/queries";
import { isTerminalStatus } from "@/lib/workflow/state-machine";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Admin Command Center",
};

export default async function AdminDashboardPage() {
  const ctx = await requireAdmin();
  const admin = createAdminClient();

  const [complaints, feedbackRes, auditRes, pendingFacRes] = await Promise.all([
    listScopedComplaints(ctx),
    admin.from("feedback").select("rating"),
    admin
      .from("audit_logs")
      .select("id, action, entity_type, created_at, actor_id, profiles(full_name)")
      .order("created_at", { ascending: false })
      .limit(8),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("approval_status", "pending"),
  ]);

  const totalCount = complaints.length;
  const pendingCount = complaints.filter((c) => !isTerminalStatus(c.status)).length;
  const unassignedCount = complaints.filter(
    (c) => !isTerminalStatus(c.status) && !c.assigned_staff_id
  ).length;
  const slaBreachedCount = complaints.filter(
    (c) => !isTerminalStatus(c.status) && c.sla_breached
  ).length;

  const resolvedDurations = complaints
    .filter((c) => c.resolved_at)
    .map(
      (c) =>
        (new Date(c.resolved_at!).getTime() - new Date(c.created_at).getTime()) /
        (1000 * 60 * 60)
    )
    .filter((h) => h >= 0);
  const avgResolutionHours =
    resolvedDurations.length > 0
      ? `${(resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length).toFixed(1)}h`
      : "—";

  const ratings = (feedbackRes.data ?? []).map((f) => f.rating);
  const avgSatisfaction =
    ratings.length > 0
      ? `${(ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)} / 5`
      : "—";

  const urgentQueue = complaints
    .filter(
      (c) =>
        !isTerminalStatus(c.status) &&
        (c.sla_breached || c.priority === "critical" || c.priority === "high")
    )
    .slice(0, 8);

  const pendingFacultyCount = pendingFacRes.count ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Operations Command Center"
        description="Live KPI overview, SLA breach tracking, urgent triage queue, and campus activity."
        badge={<Badge variant="default">Administrator</Badge>}
        actions={
          <>
            {pendingFacultyCount > 0 ? (
              <Button asChild variant="outline">
                <Link href="/admin/users">
                  Pending Faculty ({pendingFacultyCount})
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="brand">
              <Link href="/admin/complaints">
                Manage All Complaints
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Tickets"
          value={totalCount}
          helperText="All campus records"
          icon={ClipboardList}
        />
        <StatCard
          label="Open / Pending"
          value={pendingCount}
          helperText="Awaiting resolution"
          icon={Inbox}
          tone="info"
        />
        <StatCard
          label="Unassigned"
          value={unassignedCount}
          helperText="Need technician"
          icon={UserX}
          tone="warning"
        />
        <StatCard
          label="SLA Breached"
          value={slaBreachedCount}
          helperText="Overdue open tickets"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Avg Resolution"
          value={avgResolutionHours}
          helperText="Created to resolved"
          icon={Clock}
        />
        <StatCard
          label="Satisfaction"
          value={avgSatisfaction}
          helperText={`${ratings.length} ratings`}
          icon={Star}
          tone="success"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Urgent Queue */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                Urgent &amp; SLA-Breached Queue
              </CardTitle>
              <CardDescription>
                Open critical/high priority or overdue tickets requiring immediate action
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/complaints">
                Full table
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {urgentQueue.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="Urgent queue is clear"
                description="No open critical, high-priority, or SLA-breached complaints right now."
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {urgentQueue.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/complaints/${item.id}`}
                    className="flex flex-col gap-2 p-4 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-blue">
                          {item.ticket_id}
                        </span>
                        <StatusBadge status={item.status} />
                        <PriorityBadge priority={item.priority} />
                        {item.sla_breached ? (
                          <Badge variant="danger" className="text-[10px]">
                            SLA Overdue
                          </Badge>
                        ) : null}
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.location_name} &middot;{" "}
                        {item.assigned_staff_name
                          ? `Assigned to ${item.assigned_staff_name}`
                          : "Unassigned"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatRelativeDate(item.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div>
              <CardTitle className="text-base">Recent Activity</CardTitle>
              <CardDescription>Latest audited admin actions</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/audit">Audit Log</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {(auditRes.data ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">No audit entries yet.</p>
            ) : (
              <div className="space-y-3">
                {(auditRes.data ?? []).map((entry) => {
                  const actor = Array.isArray(entry.profiles)
                    ? entry.profiles[0]
                    : entry.profiles;
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-border bg-secondary/35 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-foreground">
                          {entry.action}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {entry.entity_type}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">
                        By {actor?.full_name ?? "System"} &middot;{" "}
                        {formatRelativeDate(entry.created_at)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

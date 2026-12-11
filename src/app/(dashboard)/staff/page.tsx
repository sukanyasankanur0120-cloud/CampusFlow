import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Inbox,
  Wrench,
} from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { listScopedComplaints } from "@/server/complaints/queries";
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
  title: "Staff Workbench",
};

function getSevenDaysAgoMs() {
  return Date.now() - 7 * 24 * 60 * 60 * 1000;
}

export default async function StaffDashboardPage() {
  const ctx = await requireRole(["staff"]);
  const tasks = await listScopedComplaints(ctx);

  const weekAgoMs = getSevenDaysAgoMs();

  const assignedPending = tasks.filter(
    (t) => t.status === "assigned" || t.status === "accepted" || t.status === "reopened"
  ).length;
  const inProgressCount = tasks.filter((t) => t.status === "in_progress").length;
  const completedTasks = tasks.filter((t) =>
    ["resolved", "verified", "closed"].includes(t.status)
  );
  const completedThisWeek = completedTasks.filter(
    (t) => t.resolved_at && new Date(t.resolved_at).getTime() >= weekAgoMs
  ).length;

  const durationsHours = completedTasks
    .filter((t) => t.resolved_at)
    .map(
      (t) =>
        (new Date(t.resolved_at!).getTime() - new Date(t.created_at).getTime()) /
        (1000 * 60 * 60)
    )
    .filter((h) => h >= 0);

  const avgCompletionHours =
    durationsHours.length > 0
      ? `${(durationsHours.reduce((a, b) => a + b, 0) / durationsHours.length).toFixed(1)}h`
      : "—";

  const activeQueue = tasks.filter(
    (t) => !["resolved", "verified", "closed", "rejected"].includes(t.status)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Staff Workbench"
        description={`Assigned work orders for ${ctx.profile.full_name}. Strictly scoped to tickets assigned to you.`}
        badge={<Badge variant="purple">Staff Portal</Badge>}
        actions={
          <Button asChild variant="brand">
            <Link href="/staff/tasks">
              View All Tasks
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Queue"
          value={assignedPending}
          helperText="Awaiting accept or start"
          icon={Inbox}
          tone="info"
        />
        <StatCard
          label="In Progress"
          value={inProgressCount}
          helperText="Active repairs"
          icon={Wrench}
          tone="warning"
        />
        <StatCard
          label="Completed This Week"
          value={completedThisWeek}
          helperText={`${completedTasks.length} total completed`}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Avg Completion Time"
          value={avgCompletionHours}
          helperText="Across completed tasks"
          icon={Clock}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div>
            <CardTitle className="text-base">Active Work Orders</CardTitle>
            <CardDescription>
              Tap a task to accept, update progress, or upload resolution proof photos
            </CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/staff/tasks">
              Full queue &amp; history
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {activeQueue.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No active assignments right now"
              description="New work orders assigned by Campus Administration will appear here live."
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {activeQueue.slice(0, 8).map((task) => (
                <Link
                  key={task.id}
                  href={`/staff/tasks/${task.id}`}
                  className="flex flex-col gap-2 p-4 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-brand-blue">
                        {task.ticket_id}
                      </span>
                      <StatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                      {task.sla_breached ? (
                        <Badge variant="danger" className="text-[10px]">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          SLA Overdue
                        </Badge>
                      ) : null}
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">
                      {task.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {task.location_name} &middot; {task.building} ({task.floor}, {task.room})
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatRelativeDate(task.created_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Megaphone,
  Pin,
  QrCode,
} from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import {
  getActiveAnnouncements,
  listScopedComplaints,
} from "@/server/complaints/queries";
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
  title: "Faculty Dashboard",
};

export default async function FacultyDashboardPage() {
  const ctx = await requireRole(["faculty"]);
  const [complaints, announcements] = await Promise.all([
    listScopedComplaints(ctx),
    getActiveAnnouncements(),
  ]);

  const myComplaints = complaints.filter((c) => c.reporter_id === ctx.userId);
  const deptActive = complaints.filter((c) => !isTerminalStatus(c.status)).length;
  const deptResolvedPendingVerify = complaints.filter(
    (c) => c.status === "resolved"
  ).length;
  const highOrCritical = complaints.filter(
    (c) =>
      !isTerminalStatus(c.status) &&
      (c.priority === "high" || c.priority === "critical")
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${ctx.profile.full_name}`}
        description="Monitor your personal reports and verify resolutions across your academic department."
        badge={<Badge variant="info">Faculty Workspace</Badge>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/scan">
                <QrCode className="h-4 w-4" />
                Scan QR
              </Link>
            </Button>
            <Button asChild variant="brand">
              <Link href="/faculty/report">
                <FilePlus2 className="h-4 w-4" />
                Report an Issue
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Department Active"
          value={deptActive}
          helperText={ctx.departmentName ?? "Your department"}
          icon={Building2}
          tone="info"
        />
        <StatCard
          label="High / Critical Open"
          value={highOrCritical}
          helperText="Priority lab & classroom issues"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Awaiting Verification"
          value={deptResolvedPendingVerify}
          helperText="Can verify for department"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="My Submissions"
          value={myComplaints.length}
          helperText="Filed personally"
          icon={ClipboardList}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div>
              <CardTitle className="text-base">
                Recent Department &amp; Personal Complaints
              </CardTitle>
              <CardDescription>
                Complaints reported by you or routed to{" "}
                {ctx.departmentName ?? "your department"}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/faculty/complaints">
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {complaints.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No department complaints yet"
                description="Issues filed under your department or by you will appear here."
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {complaints.slice(0, 6).map((item) => (
                  <Link
                    key={item.id}
                    href={`/faculty/complaints/${item.id}`}
                    className="flex flex-col gap-2 p-4 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-blue">
                          {item.ticket_id}
                        </span>
                        <StatusBadge status={item.status} />
                        <PriorityBadge priority={item.priority} />
                        {item.reporter_id === ctx.userId ? (
                          <Badge variant="outline" className="text-[10px]">
                            Mine
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Department
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.location_name} &middot; Reported by {item.reporter_name}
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

        <Card className="lg:col-span-4">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-brand-blue" />
              Campus Announcements
            </CardTitle>
          </CardHeader>
          <CardContent>
            {announcements.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active announcements.</p>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 5).map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{ann.title}</p>
                      {ann.is_pinned ? (
                        <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-blue" />
                      ) : null}
                    </div>
                    <p className="line-clamp-3 text-xs text-muted-foreground">{ann.body}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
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
  title: "Student Dashboard",
};

export default async function StudentDashboardPage() {
  const ctx = await requireRole(["student"]);
  const [complaints, announcements] = await Promise.all([
    listScopedComplaints(ctx, { onlyMine: true }),
    getActiveAnnouncements(),
  ]);

  const openCount = complaints.filter((c) => !isTerminalStatus(c.status)).length;
  const awaitingVerification = complaints.filter((c) => c.status === "resolved").length;
  const closedCount = complaints.filter((c) =>
    ["verified", "closed"].includes(c.status)
  ).length;
  const recent = complaints.slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${ctx.profile.full_name.split(" ")[0]}`}
        description="Track your reported campus issues, scan room QR codes, and verify completed repairs."
        badge={<Badge variant="info">Student Portal</Badge>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/scan">
                <QrCode className="h-4 w-4" />
                Scan Location QR
              </Link>
            </Button>
            <Button asChild variant="brand">
              <Link href="/student/report">
                <FilePlus2 className="h-4 w-4" />
                Report an Issue
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Open Tickets"
          value={openCount}
          helperText="Submitted & in-progress"
          icon={ClipboardList}
          tone="info"
        />
        <StatCard
          label="Awaiting Verification"
          value={awaitingVerification}
          helperText="Resolved — ready for your sign-off"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Resolved & Closed"
          value={closedCount}
          helperText="Completed repairs"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Total Submitted"
          value={complaints.length}
          helperText={ctx.profile.roll_or_employee_id ?? "Campus Student"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Complaints */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
            <div>
              <CardTitle className="text-base">Recent Complaints</CardTitle>
              <CardDescription>
                Your latest submitted tickets and live progress
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/student/complaints">
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No complaints submitted yet"
                description="Spot a broken projector, Wi-Fi dead zone, or hostel issue? Report it in seconds or scan a room QR tag."
                action={
                  <Button asChild variant="brand" size="sm">
                    <Link href="/student/report">Report your first issue</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {recent.map((item) => (
                  <Link
                    key={item.id}
                    href={`/student/complaints/${item.id}`}
                    className="flex flex-col gap-2 p-4 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-blue">
                          {item.ticket_id}
                        </span>
                        <StatusBadge status={item.status} />
                        <PriorityBadge priority={item.priority} />
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.location_name} &middot; {item.building} ({item.room})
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

        {/* Announcements */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-brand-blue" />
              Campus Announcements
            </CardTitle>
            <CardDescription>Maintenance notices &amp; campus alerts</CardDescription>
          </CardHeader>
          <CardContent>
            {announcements.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active campus announcements right now.
              </p>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 5).map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold leading-snug text-foreground">
                        {ann.title}
                      </p>
                      {ann.is_pinned ? (
                        <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-blue" />
                      ) : null}
                    </div>
                    <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {ann.body}
                    </p>
                    <p className="text-[11px] tabular-nums text-muted-foreground/80">
                      {formatRelativeDate(ann.created_at)}
                    </p>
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

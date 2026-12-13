import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, Home, IdCard, QrCode } from "lucide-react";
import { requireRole } from "@/server/auth/guards";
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
  title: "Hostel Warden Desk",
};

export default async function WardenDashboardPage() {
  const ctx = await requireRole(["warden"]);
  const complaints = await listScopedComplaints(ctx);
  const profileRec = ctx.profile as unknown as Record<string, unknown>;
  const hostelBlock =
    typeof profileRec.hostel_block === "string" ? profileRec.hostel_block : "Assigned Hostel Block";

  const open = complaints.filter((c) => !isTerminalStatus(c.status));
  const critical = open.filter(
    (c) => c.priority === "critical" || c.priority === "high" || c.sla_breached
  );
  const resolved = complaints.filter((c) =>
    ["resolved", "verified", "closed"].includes(c.status)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hostel Warden Desk — ${hostelBlock}`}
        description={`Monitoring hostel maintenance and residential complaints scoped to ${hostelBlock}.`}
        badge={<Badge variant="info">Hostel Warden</Badge>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/id">
                <IdCard className="h-4 w-4" />
                Digital ID &amp; Verifier
              </Link>
            </Button>
            <Button asChild variant="brand">
              <Link href="/scan">
                <QrCode className="h-4 w-4" />
                Scan Hostel QR
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Hostel Block Tickets"
          value={complaints.length}
          helperText={hostelBlock}
          icon={Home}
          tone="info"
        />
        <StatCard
          label="Open Issues"
          value={open.length}
          helperText="Awaiting resolution"
          icon={AlertTriangle}
          tone="warning"
        />
        <StatCard
          label="High / Overdue"
          value={critical.length}
          helperText="Priority attention needed"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Resolved"
          value={resolved.length}
          helperText="Completed hostel fixes"
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Hostel Block Complaints</CardTitle>
          <CardDescription>
            PostgreSQL RLS scopes this feed strictly to hostel issues for your assigned block.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {complaints.length === 0 ? (
            <EmptyState
              icon={Home}
              title="No hostel complaints found for your block"
              description="Hostel-related issues filed in your residential block will appear here automatically."
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {complaints.slice(0, 20).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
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
                      {item.location_name} &middot; {item.building} ({item.room}) &middot;{" "}
                      {item.is_anonymous ? "Anonymous Reporter" : item.reporter_name}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatRelativeDate(item.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

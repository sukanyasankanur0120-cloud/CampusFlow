import * as React from "react";
import type { Metadata } from "next";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
} from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Faculty Dashboard",
};

export default async function FacultyDashboardPage() {
  const ctx = await requireRole(["faculty"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${ctx.profile.full_name}`}
        description="Monitor your personal reports alongside all facility and lab complaints filed under your department."
        badge={<Badge variant="info">Faculty Workspace</Badge>}
        actions={
          <Button variant="brand" disabled>
            <FilePlus2 className="h-4 w-4" />
            Report Academic Issue
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Department Active"
          value="—"
          helperText={ctx.departmentName ?? "Your department"}
          icon={Building2}
          tone="info"
        />
        <StatCard
          label="High / Critical"
          value="—"
          helperText="Priority lab & classroom issues"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="My Submissions"
          value="—"
          helperText="Filed personally"
          icon={ClipboardList}
          tone="warning"
        />
        <StatCard
          label="Resolved This Month"
          value="—"
          helperText="Department turnaround"
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      <EmptyState
        icon={Building2}
        title="Department complaint hub ready"
        description="Approved faculty access is active with department-scoped PostgreSQL RLS. Department complaint tables, lab QR reporting, and comment threads connect here in Phase 2."
      />
    </div>
  );
}

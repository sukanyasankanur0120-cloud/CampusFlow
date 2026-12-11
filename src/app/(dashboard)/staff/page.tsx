import * as React from "react";
import type { Metadata } from "next";
import { CheckCircle2, Clock, Inbox, Wrench } from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Staff Workbench",
};

export default async function StaffDashboardPage() {
  const ctx = await requireRole(["staff"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Staff Workbench"
        description={`Assigned maintenance queue for ${ctx.profile.full_name}. Only tickets actively assigned to you appear here.`}
        badge={<Badge variant="purple">Staff Portal</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Pending Acceptance"
          value="—"
          helperText="New assignments"
          icon={Inbox}
          tone="info"
        />
        <StatCard
          label="In Progress"
          value="—"
          helperText="Active work orders"
          icon={Wrench}
          tone="warning"
        />
        <StatCard
          label="Due Within 24h"
          value="—"
          helperText="Upcoming SLA targets"
          icon={Clock}
          tone="danger"
        />
        <StatCard
          label="Completed"
          value="—"
          helperText="With resolution proof"
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      <EmptyState
        icon={Wrench}
        title="Assigned work-order queue ready"
        description="Your staff session is isolated by strict assignment-only RLS policies. Accepting/rejecting tasks, updating repair status, and uploading resolution proof arrive in Phase 2."
      />
    </div>
  );
}

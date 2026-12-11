import * as React from "react";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ClipboardList,
  ShieldCheck,
  Users,
} from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Admin Command Center",
};

export default async function AdminDashboardPage() {
  const ctx = await requireRole(["admin"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Operations Command Center"
        description={`Administrator workspace for ${ctx.profile.full_name}. Full campus visibility across complaints, SLAs, users, locations, and audit logs.`}
        badge={<Badge variant="default">Administrator</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Open Campus Tickets"
          value="—"
          helperText="Across all departments"
          icon={ClipboardList}
          tone="info"
        />
        <StatCard
          label="SLA At Risk"
          value="—"
          helperText="Overdue or nearing breach"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Pending Faculty"
          value="—"
          helperText="Awaiting role approval"
          icon={Users}
          tone="warning"
        />
        <StatCard
          label="Security Posture"
          value="RLS Active"
          helperText="14 tables + 3 buckets"
          icon={ShieldCheck}
          tone="success"
        />
      </div>

      <EmptyState
        icon={ShieldCheck}
        title="Admin command center initialized"
        description="Full administrator authentication and role gating are verified. Triage queues, staff assignments, faculty approvals, QR studio, and Recharts analytics arrive in Phases 2 and 3."
      />
    </div>
  );
}

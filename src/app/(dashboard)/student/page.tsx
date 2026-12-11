import * as React from "react";
import type { Metadata } from "next";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  QrCode,
} from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Student Dashboard",
};

export default async function StudentDashboardPage() {
  const ctx = await requireRole(["student"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${ctx.profile.full_name.split(" ")[0]}`}
        description="Track your reported campus issues, scan room QR codes, and verify completed repairs."
        badge={<Badge variant="info">Student Portal</Badge>}
        actions={
          <>
            <Button variant="outline" disabled>
              <QrCode className="h-4 w-4" />
              Scan Location QR
            </Button>
            <Button variant="brand" disabled>
              <FilePlus2 className="h-4 w-4" />
              New Complaint
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Open Tickets"
          value="—"
          helperText="Submitted & in-progress"
          icon={ClipboardList}
          tone="info"
        />
        <StatCard
          label="Awaiting Verification"
          value="—"
          helperText="Ready for your review"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Resolved & Closed"
          value="—"
          helperText="Completed repairs"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Roll Number"
          value={ctx.profile.roll_or_employee_id ?? "N/A"}
          helperText={ctx.departmentName ?? "Campus Student"}
        />
      </div>

      <EmptyState
        icon={ClipboardList}
        title="Student complaint workspace ready"
        description="Your authenticated student shell and database RLS policies are active. Complaint submission, QR scanning, evidence upload, and live ticket tracking will connect here in Phase 2."
      />
    </div>
  );
}

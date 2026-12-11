import * as React from "react";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { listScopedComplaints } from "@/server/complaints/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ComplaintsListClient } from "@/features/complaints/components/complaints-list-client";

export const metadata: Metadata = {
  title: "Assigned Tasks & Completed History",
};

export default async function StaffTasksPage() {
  const ctx = await requireRole(["staff"]);
  const tasks = await listScopedComplaints(ctx);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assigned Tasks & History"
        description="Filter between pending assignments, active repairs, and your completed work history."
      />
      <ComplaintsListClient
        complaints={tasks}
        detailBasePath="/staff/tasks"
        currentUserId={ctx.userId}
        emptyTitle="No assigned tasks found"
        emptyDescription="Tasks assigned to you by Campus Administration will appear here."
      />
    </div>
  );
}

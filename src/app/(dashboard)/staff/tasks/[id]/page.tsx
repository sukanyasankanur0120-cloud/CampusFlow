import * as React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { getComplaintDetail } from "@/server/complaints/queries";
import { ComplaintDetailClient } from "@/features/complaints/components/complaint-detail-client";
import { StaffTaskActionPanel } from "@/features/staff/components/staff-task-action-panel";

export const metadata: Metadata = {
  title: "Work Order Detail",
};

export default async function StaffTaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRole(["staff"]);
  const { id } = await params;
  const detail = await getComplaintDetail(id, ctx);

  if (!detail) {
    notFound();
  }

  return (
    <ComplaintDetailClient
      detail={detail}
      currentUserId={ctx.userId}
      currentUserRole={ctx.profile.role}
      currentUserDepartmentId={ctx.profile.department_id}
      backHref="/staff/tasks"
      extraSidePanel={
        <StaffTaskActionPanel
          complaintId={detail.complaint.id}
          status={detail.complaint.status}
          isOnHold={detail.isOnHold}
          existingResolutionProofCount={detail.resolutionImages.length}
        />
      }
    />
  );
}

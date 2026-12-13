import * as React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { getComplaintDetail, getStaffWorkloads } from "@/server/complaints/queries";
import { ComplaintDetailClient } from "@/features/complaints/components/complaint-detail-client";
import { AdminComplaintActionPanel } from "@/features/admin/components/admin-complaint-action-panel";
import { AdminThreadSummaryCard } from "@/features/ai/components/admin-thread-summary-card";

export const metadata: Metadata = {
  title: "Admin Complaint Workbench",
};

export default async function AdminComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAdmin();
  const { id } = await params;
  const admin = createAdminClient();

  const [detail, staffList, othersRes] = await Promise.all([
    getComplaintDetail(id, ctx),
    getStaffWorkloads(),
    admin
      .from("complaints")
      .select("id, ticket_id, title")
      .neq("id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <ComplaintDetailClient
      detail={detail}
      currentUserId={ctx.userId}
      currentUserRole={ctx.profile.role}
      currentUserDepartmentId={ctx.profile.department_id}
      backHref="/admin/complaints"
      extraSidePanel={
        <div className="space-y-6">
          <AdminComplaintActionPanel
            complaintId={detail.complaint.id}
            currentStatus={detail.complaint.status}
            currentPriority={detail.complaint.priority}
            currentStaffId={detail.activeAssignment?.staff_id ?? null}
            departmentId={detail.complaint.department_id}
            isAnonymous={detail.complaint.is_anonymous}
            staffList={staffList}
            otherComplaints={othersRes.data ?? []}
          />
          <AdminThreadSummaryCard complaintId={detail.complaint.id} />
        </div>
      }
    />
  );
}

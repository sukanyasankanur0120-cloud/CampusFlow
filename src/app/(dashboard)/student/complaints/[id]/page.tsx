import * as React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { getComplaintDetail } from "@/server/complaints/queries";
import { ComplaintDetailClient } from "@/features/complaints/components/complaint-detail-client";

export const metadata: Metadata = {
  title: "Complaint Details",
};

export default async function StudentComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRole(["student"]);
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
      backHref="/student/complaints"
    />
  );
}

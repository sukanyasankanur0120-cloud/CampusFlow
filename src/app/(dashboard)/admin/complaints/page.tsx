import * as React from "react";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import {
  getStaffWorkloads,
  listScopedComplaints,
} from "@/server/complaints/queries";
import { PageHeader } from "@/components/layout/page-header";
import { AdminComplaintsTable } from "@/features/admin/components/admin-complaints-table";

export const metadata: Metadata = {
  title: "All Campus Complaints",
};

export default async function AdminComplaintsPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string }>;
}) {
  const ctx = await requireAdmin();
  const params = await searchParams;
  const admin = createAdminClient();

  const [complaints, deptsRes, locsRes, staffList] = await Promise.all([
    listScopedComplaints(ctx),
    admin.from("departments").select("id, name").order("name", { ascending: true }),
    admin.from("locations").select("id, name, code").order("name", { ascending: true }),
    getStaffWorkloads(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Campus Complaints"
        description="Search, filter, assign technicians, and run audited bulk operations across every campus ticket."
      />
      <AdminComplaintsTable
        complaints={complaints}
        departments={deptsRes.data ?? []}
        locations={locsRes.data ?? []}
        staffList={staffList}
        initialLocationId={params.location}
      />
    </div>
  );
}

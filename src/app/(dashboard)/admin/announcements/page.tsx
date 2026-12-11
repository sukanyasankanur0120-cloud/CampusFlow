import * as React from "react";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { AdminAnnouncementsClient } from "@/features/admin/components/admin-announcements-client";

export const metadata: Metadata = {
  title: "Announcements",
};

export default async function AdminAnnouncementsPage() {
  await requireAdmin();
  const admin = createAdminClient();

  const [annRes, deptRes] = await Promise.all([
    admin
      .from("announcements")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    admin.from("departments").select("id, name").order("name", { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Announcements"
        description="Broadcast scheduled maintenance, policy notices, and campus alerts by role or department."
      />
      <AdminAnnouncementsClient
        announcements={annRes.data ?? []}
        departments={deptRes.data ?? []}
      />
    </div>
  );
}

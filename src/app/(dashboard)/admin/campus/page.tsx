import * as React from "react";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { getPrioritySlaConfig } from "@/server/settings/sla";
import { PageHeader } from "@/components/layout/page-header";
import { AdminCampusClient } from "@/features/admin/components/admin-campus-client";

export const metadata: Metadata = {
  title: "Campus, Routing & SLA Settings",
};

export default async function AdminCampusPage() {
  await requireAdmin();
  const admin = createAdminClient();

  const [deptsRes, locsRes, qrsRes, catsRes, prioritySla] = await Promise.all([
    admin.from("departments").select("*").order("name", { ascending: true }),
    admin
      .from("locations")
      .select("*")
      .order("building", { ascending: true })
      .order("name", { ascending: true }),
    admin.from("qr_codes").select("location_id").eq("active", true),
    admin.from("complaint_categories").select("*").order("label", { ascending: true }),
    getPrioritySlaConfig(),
  ]);

  const activeQrLocIds = new Set((qrsRes.data ?? []).map((q) => q.location_id));
  const locations = (locsRes.data ?? []).map((l) => ({
    ...l,
    hasActiveQr: activeQrLocIds.has(l.id),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Directory, Auto-Routing & SLA Policy"
        description="Manage departments, campus locations, category routing rules, and priority-based SLA hours."
      />
      <AdminCampusClient
        departments={deptsRes.data ?? []}
        locations={locations}
        categories={catsRes.data ?? []}
        prioritySla={prioritySla}
      />
    </div>
  );
}

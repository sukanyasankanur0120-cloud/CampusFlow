import * as React from "react";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import {
  AdminAuditClient,
  type AuditLogRow,
} from "@/features/admin/components/admin-audit-client";

export const metadata: Metadata = {
  title: "Immutable Audit Logs",
};

export default async function AdminAuditPage() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data } = await admin
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, old_data, new_data, created_at, profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(150);

  const logs: AuditLogRow[] = (data ?? []).map((row) => {
    const actor = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      actor_name: actor?.full_name ?? "System",
      old_data: row.old_data,
      new_data: row.new_data,
      created_at: row.created_at,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Immutable Audit Logs"
        description="Read-only record of role changes, user provisioning, assignments, SLA updates, and administrative actions."
      />
      <AdminAuditClient logs={logs} />
    </div>
  );
}

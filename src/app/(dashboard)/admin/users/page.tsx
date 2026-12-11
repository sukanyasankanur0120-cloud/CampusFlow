import * as React from "react";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { AdminUsersClient } from "@/features/admin/components/admin-users-client";

export const metadata: Metadata = {
  title: "Users & Approvals",
};

export default async function AdminUsersPage() {
  const ctx = await requireAdmin();
  const admin = createAdminClient();

  const [usersRes, deptsRes] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: false }),
    admin.from("departments").select("id, name, code").order("name", { ascending: true }),
  ]);

  const deptMap = new Map((deptsRes.data ?? []).map((d) => [d.id, d.name]));
  const users = (usersRes.data ?? []).map((u) => ({
    ...u,
    department_name: u.department_id ? (deptMap.get(u.department_id) ?? null) : null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Faculty Approvals"
        description="Provision operations staff and administrators, review pending faculty registrations, and manage account access."
      />
      <AdminUsersClient
        users={users}
        departments={deptsRes.data ?? []}
        currentAdminId={ctx.userId}
      />
    </div>
  );
}

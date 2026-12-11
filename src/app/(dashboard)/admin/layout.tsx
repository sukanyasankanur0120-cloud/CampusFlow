import * as React from "react";
import { requireRole } from "@/server/auth/guards";
import { AppShell } from "@/components/layout/app-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireRole(["admin"]);
  return (
    <AppShell profile={ctx.profile} departmentName={ctx.departmentName}>
      {children}
    </AppShell>
  );
}

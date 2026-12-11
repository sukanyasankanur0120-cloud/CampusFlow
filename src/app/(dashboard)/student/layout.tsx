import * as React from "react";
import { requireRole } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { AppShell } from "@/components/layout/app-shell";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireRole(["student"]);
  const notif = await getUserNotifications(10);
  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications}
    >
      {children}
    </AppShell>
  );
}

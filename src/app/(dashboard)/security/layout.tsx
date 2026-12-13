import * as React from "react";
import { requireRole } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { AppShell } from "@/components/layout/app-shell";

export default async function SecurityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireRole(["security"]);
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

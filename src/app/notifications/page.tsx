import * as React from "react";
import type { Metadata } from "next";
import { requireAuth } from "@/server/auth/guards";
import {
  getActiveAnnouncements,
  getUserNotifications,
} from "@/server/complaints/queries";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationsCenterClient } from "@/features/notifications/components/notifications-center-client";

export const metadata: Metadata = {
  title: "Notifications & Announcements",
};

export default async function NotificationsPage() {
  const ctx = await requireAuth();
  const [notif, announcements] = await Promise.all([
    getUserNotifications(50),
    getActiveAnnouncements(),
  ]);

  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications.slice(0, 10)}
    >
      <div className="space-y-6">
        <PageHeader
          title="Notifications & Announcements"
          description="Stay updated on ticket status changes, assignments, comments, and campus notices."
        />
        <NotificationsCenterClient
          userRole={ctx.profile.role}
          notifications={notif.notifications}
          announcements={announcements}
        />
      </div>
    </AppShell>
  );
}

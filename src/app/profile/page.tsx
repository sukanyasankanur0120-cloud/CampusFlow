import * as React from "react";
import type { Metadata } from "next";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileEditor } from "@/features/profile/components/profile-editor";

export const metadata: Metadata = {
  title: "My Profile",
};

export default async function ProfilePage() {
  const ctx = await requireAuth();
  const notif = await getUserNotifications(10);

  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications}
    >
      <div className="space-y-6">
        <PageHeader
          title="My Profile & Security"
          description="Manage your contact details, avatar photo, and account password."
        />
        <ProfileEditor profile={ctx.profile} departmentName={ctx.departmentName} />
      </div>
    </AppShell>
  );
}

import * as React from "react";
import type { Metadata } from "next";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { QrScannerClient } from "@/features/qr/components/qr-scanner-client";

export const metadata: Metadata = {
  title: "Scan Location QR",
};

export default async function ScanPage() {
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
          title="Scan Location QR Tag"
          description="Scan a campus QR poster with your camera or enter the location code to jump straight into a pre-filled complaint."
        />
        <QrScannerClient userRole={ctx.profile.role} />
      </div>
    </AppShell>
  );
}

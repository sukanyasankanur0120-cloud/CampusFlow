import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getGatePassWorkspaceData } from "@/modules/gate-pass/queries";
import { SecurityGateClient } from "@/modules/gate-pass/components/security-gate-client";

export const metadata = {
  title: "Security Gate Scanner",
};

export default async function SecurityGateScannerPage() {
  const ctx = await requireAuth();
  if (!["security", "warden", "admin"].includes(ctx.profile.role)) {
    redirect("/access-denied?required=security");
  }

  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getGatePassWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
  ]);

  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications}
    >
      <div className="space-y-6">
        <PageHeader
          title="Campus Gate Pass Scanner"
          description="Verify time-windowed QR gate passes or Digital Campus IDs and log student exits and returns."
        />
        <SecurityGateClient logs={data.gateLogs} />
      </div>
    </AppShell>
  );
}

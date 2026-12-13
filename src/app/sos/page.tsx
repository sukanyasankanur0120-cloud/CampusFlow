import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getSosWorkspaceData } from "@/modules/sos/queries";
import { SosWorkspace } from "@/modules/sos/components/sos-workspace";

export const metadata = {
  title: "Emergency SOS",
};

export default async function SosPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getSosWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Emergency SOS Dispatch"
          description="Realtime campus emergency alerts with hold-to-confirm protection, privacy-first location purging, and map-free coordinate dispatch."
        />
        <SosWorkspace role={ctx.profile.role} data={data} />
      </div>
    </AppShell>
  );
}

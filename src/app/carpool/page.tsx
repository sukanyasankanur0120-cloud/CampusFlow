import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getCarpoolWorkspaceData } from "@/modules/carpool/queries";
import { CarpoolWorkspace } from "@/modules/carpool/components/carpool-workspace";

export const metadata = { title: "Ride & Carpool Board" };

export default async function CarpoolPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getCarpoolWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Ride & Carpool Board"
          description="Share verified campus trips with atomic seat management, women-only filters, and post-acceptance safety contacts."
        />
        <CarpoolWorkspace data={data} />
      </div>
    </AppShell>
  );
}

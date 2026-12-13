import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getVisitorsWorkspaceData } from "@/modules/visitors/queries";
import { VisitorsWorkspace } from "@/modules/visitors/components/visitors-workspace";

export const metadata = {
  title: "Visitor Management",
};

export default async function VisitorsPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getVisitorsWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Visitor Management"
          description="Pre-register campus guests with QR passes, approve walk-in arrivals, track who is inside, and enforce security blacklists."
        />
        <VisitorsWorkspace userId={ctx.userId} role={ctx.profile.role} data={data} />
      </div>
    </AppShell>
  );
}

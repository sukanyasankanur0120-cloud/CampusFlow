import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getOpportunitiesWorkspaceData } from "@/modules/opportunities/queries";
import { OpportunitiesWorkspace } from "@/modules/opportunities/components/opportunities-workspace";

export const metadata = { title: "Opportunities Board" };

export default async function OpportunitiesPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getOpportunitiesWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Opportunities Board"
          description="Internships, hackathons, scholarships, and competitions with bookmarking and automated 3-day & 1-day deadline reminders."
        />
        <OpportunitiesWorkspace data={data} />
      </div>
    </AppShell>
  );
}

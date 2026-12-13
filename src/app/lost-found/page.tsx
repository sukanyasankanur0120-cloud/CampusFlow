import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getLostFoundWorkspaceData } from "@/modules/lost-found/queries";
import { LostFoundWorkspace } from "@/modules/lost-found/components/lost-found-workspace";

export const metadata = { title: "Lost & Found" };

export default async function LostFoundPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getLostFoundWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Lost & Found"
          description="Report lost or found campus items with AI-assisted match suggestions and private finder verification questions."
        />
        <LostFoundWorkspace data={data} />
      </div>
    </AppShell>
  );
}

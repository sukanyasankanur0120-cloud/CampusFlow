import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getResourcesWorkspaceData } from "@/modules/resources/queries";
import { ResourcesWorkspace } from "@/modules/resources/components/resources-workspace";

export const metadata = { title: "Study Resources Hub" };

export default async function ResourcesPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getResourcesWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Study Resources Hub"
          description="Faculty-verified lecture notes, previous-year question papers (PYQs), lab manuals, and AI-extracted topic tags."
        />
        <ResourcesWorkspace data={data} />
      </div>
    </AppShell>
  );
}

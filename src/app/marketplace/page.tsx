import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getMarketplaceWorkspaceData } from "@/modules/marketplace/queries";
import { MarketplaceWorkspace } from "@/modules/marketplace/components/marketplace-workspace";

export const metadata = { title: "Campus Marketplace" };

export default async function MarketplacePage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getMarketplaceWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Campus Marketplace"
          description="Buy, sell, lend, or give away textbooks, lab coats, calculators, and electronics with privacy-protected contact requests."
        />
        <MarketplaceWorkspace data={data} />
      </div>
    </AppShell>
  );
}
